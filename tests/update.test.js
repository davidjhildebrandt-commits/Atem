"use strict";
/* Nicht im üblichen Gerüst: Push-Server ohne Netz, Service Worker mit zwei Fassungen, Kennungen fremder Geräte */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), test = require("node:test");
const { pruefe, assert, tag, ms, ci, atem } = require("./hilfe");
const { chromium } = require("playwright");
const APP = path.resolve(process.env.APP_DIR || path.join(__dirname, ".."));

test("Push-Server: neuer Plan während des Sendens bleibt, fremde Adressen abgelehnt", async t => {
  const { Hub } = await import("data:text/javascript;base64," + fs.readFileSync(path.join(APP, "push/worker.js")).toString("base64"));
  const m = new Map(), st = {
    get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k), setAlarm: async () => {}, deleteAlarm: async () => {},
    list: async ({ prefix, limit = 1e9 }) => new Map([...m].filter(([k]) => k.startsWith(prefix)).sort().slice(0, limit).map(([k, v]) => [k, structuredClone(v)])),
  };
  const b64 = u => Buffer.from(u).toString("base64url"), kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const keys = { p256dh: b64(await crypto.subtle.exportKey("raw", kp.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))) };
  const hub = new Hub({ storage: st }), plane = async (endpoint, jobs) => (await hub.fetch(new Request("https://push.test/schedule", { method: "POST", body: JSON.stringify({ sub: { endpoint, keys }, jobs }) }))).status;
  const geraete = async () => Object.fromEntries([...(await st.list({ prefix: "s:" })).values()].map(v => [v.sub.endpoint, v.jobs.map(j => j.id)]));
  for (const u of ["https://example.org/x", "http://web.push.apple.com/x", "https://web.push.apple.com.example.org/x", "https://web.push.apple.com:444/x"]) assert.equal(await plane(u, [{ id: "ne", at: Date.now() + 1e6 }]), 400, u);
  const A = "https://web.push.apple.com/a", B = "https://fcm.googleapis.com/fcm/send/b", jetzt = Date.now();
  for (const u of [A, B]) assert.equal(await plane(u, [{ id: "ne", at: jetzt + 1000 }, { id: "ee", at: jetzt + 9e6 }]), 200);
  const zweites = Object.keys(await geraete())[1], echt = globalThis.fetch; let n = 0;
  t.after(() => { globalThis.fetch = echt; });
  globalThis.fetch = async () => { if (!n++) await plane(zweites, [{ id: "fi", at: jetzt + 5e6 }]); return { status: 201 }; };
  await hub.alarm();
  assert.equal(n, 2); assert.deepEqual((await geraete())[zweites], ["fi"]);
});

test("Neue Fassung: Service Worker übernimmt, Daten bleiben, danach auch ohne Netz", { timeout: 60000, skip: process.env.MOTOR === "webkit" && "Playwright steuert Service Worker nur in Chromium" }, async t => {
  let v = "alt";
  const server = http.createServer((q, a) => {
    const p = q.url.split("?")[0], f = path.join(APP, path.normalize(p === "/" ? "/index.html" : p));
    if (!fs.existsSync(f)) { a.writeHead(404); a.end(); return; }
    let b = fs.readFileSync(f); const e = path.extname(f);
    if (e === ".js") b = String(b).replace(/const CACHE = "[^"]+"/, 'const CACHE = "atem-test-' + v + '"');
    if (e === ".html") b = String(b).replace("<html", '<html data-v="' + v + '"');
    a.writeHead(200, { "Content-Type": { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".webmanifest": "application/manifest+json" }[e] || "image/png" }); a.end(b);
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch(); t.after(async () => { await browser.close(); server.closeAllConnections(); server.close(); });
  const basis = "http://127.0.0.1:" + server.address().port, days = JSON.stringify({ [tag(1)]: { checkin: ci() } });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, storageState: { cookies: [], origins: [{ origin: basis, localStorage: [{ name: "atem.days", value: days }, { name: "atem.goals", value: '{"atem":5}' }] }] } });
  const s = await ctx.newPage(), fassung = w => s.waitForFunction(w => document.documentElement.dataset.v === w && !!navigator.serviceWorker.controller, w);
  await s.goto(basis + "/"); await s.evaluate(() => navigator.serviceWorker.ready); await fassung("alt");
  v = "neu"; await s.evaluate(async () => { (await navigator.serviceWorker.getRegistration()).update(); }); await fassung("neu");   // lädt von selbst neu
  await s.waitForFunction(async () => (await caches.keys()).join() === "atem-test-neu");
  await ctx.setOffline(true); await s.reload(); await fassung("neu");
  assert.deepEqual(await s.evaluate(() => [Object.keys(JSON.parse(localStorage.getItem("atem.days"))), localStorage.getItem("atem.goals"), localStorage.getItem("atem.neu")]), [[tag(1)], '{"atem":5}', null]);
});

pruefe("Hinweis zum Home-Bildschirm: nur im Handy-Browser, je Gerät passend", async a => {
  const I = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", M = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
  const P = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36", S = P.replace("Chrome/", "SamsungBrowser/26.0 Chrome/");
  for (const [n, ua, punkte, inst, soll] of [["iPhone", I, 5, false, /in Safari.*beginnt leer/], ["iPhone, installiert", I, 5, true, null], ["iPad", M, 5, false, /in Safari/], ["Mac", M, 0, false, null], ["Android", P, 5, false, /in Chrome/], ["Samsung", S, 5, false, /Menü deines Browsers/]]) {
    const c = await a.ctx.browser().newContext({ userAgent: ua, viewport: { width: 393, height: 852 }, serviceWorkers: "block" }), s = await c.newPage();
    await s.addInitScript(([p, i]) => { Object.defineProperty(navigator, "maxTouchPoints", { get: () => p }); Object.defineProperty(navigator, "standalone", { get: () => i }); if (!localStorage.getItem("atem.tour")) localStorage.setItem("atem.tour", '"done"'); }, [punkte, inst]);
    await s.goto(a.s.url()); const k = s.locator("#homeCard");
    assert.equal(await k.isVisible(), !!soll, n);
    if (soll) { assert.match(await k.innerText(), soll, n); await s.locator("#homeOk").click(); await s.reload(); assert.ok(!(await k.isVisible()), n + ": weggetippt"); }
    await c.close();
  }
});

pruefe("Voreinstellungen: Backup ohne Einstellungen bringt die alten, Backup eines neuen Geräts ändert sie nicht", { leer: true }, async a => {
  const fragen = async () => (await a.text("ciFormCard")).match(/geraucht|gekifft/g);
  const lade = async j => { const neu = a.s.waitForEvent("load"); await a.id("impFile").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(j)) }); await neu; };
  await a.s.locator("#tour.on").waitFor(); await a.s.keyboard.press("Escape"); assert.equal(await fragen(), null);
  await lade({ app: "atem", v: 3, days: { [tag(1)]: { sessions: [atem(tag(1))] } } }); assert.deepEqual(await fragen(), ["geraucht", "gekifft"]);
  await lade({ app: "atem", v: 4, days: { [tag(2)]: { checkin: ci() } }, ls: { "atem.neu": 1, "atem.goals": { atem: 5 } } });
  assert.deepEqual(await a.lies("atem.goals"), { atem: 5 }); assert.deepEqual(await fragen(), ["geraucht", "gekifft"]);
});

const strongMob = (() => {
  const days = { [tag(2)]: { small: [{ id: "l", t: ms(tag(2)), h: "lesen" }] } };
  for (let n = 3; n <= 16; n += 2) days[tag(n)] = { gym: [{ id: "s" + n, t: ms(tag(n)), end: ms(tag(n), "12:20"), plan: "S", src: "strong", name: "Mobility", ex: [] }] };
  return { ls: { "atem.days": days, "atem.goals": { stretch: 3 }, "atem.consTab": "training" } };
})();
pruefe("Konsistenz: Mobility aus Strong zählt auch vor dem ersten eigenen Eintrag", strongMob, async a => {
  await a.reiter("Profil");
  assert.match(await a.s.locator("#ovCons .cons", { hasText: "Mobility" }).innerText(), /7\/7/);   // 4. bis 20. Januar: 17 Tage × 3 / 7
  await a.unter("Habits"); assert.match(await a.s.locator("#ovCons .cons", { hasText: "Lesen" }).innerText(), /1\/3/);
});
