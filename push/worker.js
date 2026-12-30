// Push server for the Habit Tracker (Cloudflare Worker + one Durable Object).
// Data kept here on purpose is minimal: per device only the push subscription and the next reminders as {id, at}
// (id = kind of reminder, at = time). No texts, goals or other personal values. A device's entry is deleted
// as soon as it has no reminders left or the push service reports it gone.
// The app sends its push subscription and a list of reminders ({id, at});
// the Durable Object wakes up at the right time (alarm) and sends a Web Push (RFC 8291 + VAPID).
// VAPID keys are created on first use and kept in Durable Object storage, so no secrets are needed.

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
// fixed texts per reminder kind, so no personal content has to be sent or stored
const TEXT = {
  fi: ["Noch 1 Stunde fasten", "Dein Fastenziel ist in einer Stunde erreicht."],
  fw: ["Noch 1 Stunde bis zum Ziel", "Dein Wasserfasten erreicht in einer Stunde das Ziel."],
  ne: ["Nahrungsergänzungsmittel", "Zeit für deine Nahrungsergänzungsmittel. In der App abhaken."],
  qc: ["Kurz-Check-in", "Wie geht es dir gerade? Tippe für einen Kurz-Check-in."],
  ee: ["Essfenster schließt in 1 Stunde", "Nach der letzten Mahlzeit „Fasten starten“ tippen."],
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: Object.assign({ "Content-Type": "application/json" }, CORS) });

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const hub = env.HUB.get(env.HUB.idFromName("main"));
    return hub.fetch(req);
  }
};

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const cat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; a.forEach(x => { out.set(x, o); o += x.length; }); return out; };
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}
async function sha(s) { return b64u(await crypto.subtle.digest("SHA-256", enc.encode(s))).slice(0, 24); }

// RFC 8291 (aes128gcm) payload encryption
async function encrypt(sub, payload) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = await hmac(prkKey, cat(enc.encode("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(enc.encode(payload), new Uint8Array([2]))));
  const head = new Uint8Array(21); head.set(salt); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return cat(head, asPub, ct);
}

export class Hub {
  constructor(state) { this.st = state.storage; }

  async vapid() {
    let v = await this.st.get("vapid");
    if (!v) {
      const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      v = { pub: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), priv: await crypto.subtle.exportKey("jwk", kp.privateKey) };
      await this.st.put("vapid", v);
    }
    return v;
  }

  async send(sub, msg) {
    const v = await this.vapid(), aud = new URL(sub.endpoint).origin;
    const h = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
    const c = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://github.com/davidjhildebrandt-commits/Atem" })));
    const key = await crypto.subtle.importKey("jwk", v.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const sig = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(h + "." + c)));
    const body = await encrypt(sub, JSON.stringify(msg));
    const r = await fetch(sub.endpoint, { method: "POST", body, headers: {
      "Authorization": "vapid t=" + h + "." + c + "." + sig + ", k=" + v.pub,
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": "3600", "Urgency": "high" } });
    return r.status;
  }

  async arm() {
    const all = await this.st.list({ prefix: "s:" });
    let next = Infinity;
    for (const [, v] of all) for (const j of v.jobs) next = Math.min(next, j.at);
    if (next < Infinity) await this.st.setAlarm(Math.max(Date.now() + 1000, next)); else await this.st.deleteAlarm();
  }

  async alarm() {
    const now = Date.now() + 5000, all = await this.st.list({ prefix: "s:" });
    for (const [k, v] of all) {
      const due = v.jobs.filter(j => j.at <= now);
      if (!due.length) continue;
      v.jobs = v.jobs.filter(j => j.at > now);
      let gone = false;
      for (const j of due) {
        if (Date.now() - j.at > 30 * 60e3) continue;   // missed by more than 30 min: skip
        const tx = TEXT[j.id] || ["Habit Tracker", "Erinnerung"];
        try { const s = await this.send(v.sub, { title: tx[0], body: tx[1], tag: j.id }); if (s === 404 || s === 410) gone = true; } catch (e) {}
      }
      if (gone || !v.jobs.length) await this.st.delete(k); else await this.st.put(k, v);
    }
    await this.arm();
  }

  async fetch(req) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/vapid") return json({ key: (await this.vapid()).pub });
      if (req.method !== "POST") return json({ ok: true, app: "atem-push" });
      const b = await req.json();
      if (!b || !b.sub || typeof b.sub.endpoint !== "string" || !b.sub.keys) return json({ error: "sub fehlt" }, 400);
      const k = "s:" + await sha(b.sub.endpoint);
      if (url.pathname === "/schedule") {
        const jobs = (Array.isArray(b.jobs) ? b.jobs : []).slice(0, 80)
          .filter(j => j && Number(j.at) > 0)
          .filter(j => TEXT[j.id] && Number(j.at) < Date.now() + 40 * 864e5)
          .map(j => ({ id: String(j.id), at: Number(j.at) }));
        if (jobs.length) await this.st.put(k, { sub: { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, jobs });
        else await this.st.delete(k);
        await this.arm();
        return json({ ok: true, jobs: jobs.length });
      }
      if (url.pathname === "/test") {
        const s = await this.send(b.sub, { title: "Test", body: "Benachrichtigungen funktionieren.", tag: "test" });
        return json({ ok: s >= 200 && s < 300, status: s });
      }
      return json({ error: "unbekannt" }, 404);
    } catch (e) { return json({ error: String(e && e.message || e) }, 500); }
  }
}
