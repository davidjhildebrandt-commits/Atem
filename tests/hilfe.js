"use strict";
/* Gemeinsames Gerüst: kleiner Server, Browser, feste Uhrzeit, Sammeln von Konsolenfehlern. */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const nodeTest = require("node:test"), assert = require("node:assert/strict");
const pw = require("playwright"), MOTOR = process.env.MOTOR || "chromium";   // MOTOR=webkit: Technik von Safari

const APP = path.resolve(process.env.APP_DIR || path.join(__dirname, ".."));
const TYP = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".png": "image/png", ".json": "application/json" };

/* Mittwoch, 20. Januar 2027, 10:00 Uhr in Berlin. Alle Tests rechnen von hier aus. */
const HEUTE = "2027-01-20", JETZT = new Date("2027-01-20T10:00:00+01:00").getTime();
const MIN = 6e4, STD = 36e5, TAG = 864e5;
/* Tagesschlüssel n Tage vor HEUTE; ms(k, "08:30") = Zeitpunkt in Berlin (im Testzeitraum immer Winterzeit) */
const tag = n => new Date(Date.UTC(2027, 0, 20) - n * TAG).toISOString().slice(0, 10);
const ms = (k, hm = "12:00") => new Date(k + "T" + hm + ":00+01:00").getTime();

let server, browser, basis;
nodeTest.before(async () => {
  if (!fs.existsSync(path.join(APP, "index.html"))) throw new Error("Keine index.html in " + APP + " (APP_DIR prüfen)");
  server = http.createServer((q, a) => {
    const p = path.normalize(decodeURIComponent(q.url.split("?")[0])), f = path.join(APP, p === "/" ? "index.html" : p);
    if (!f.startsWith(APP + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { a.writeHead(404); a.end(); return; }
    a.writeHead(200, { "Content-Type": TYP[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(a);
  });
  await new Promise(ok => server.listen(Number(process.env.PORT) || 0, "127.0.0.1", ok));
  basis = "http://127.0.0.1:" + server.address().port;
  browser = await pw[MOTOR].launch();
});
nodeTest.after(async () => { if (browser) await browser.close(); if (server) { server.closeAllConnections(); server.close(); } });

/* öffnet die App mit eigenem, leerem Speicher. ls: { "atem.days": {...}, ... }, zeit: Startzeit in ms.
   Der wöchentliche Backup-Hinweis gilt als heute schon weggetippt, sonst liegt er in jedem Test über den unteren Knöpfen. */
async function oeffne({ ls = {}, zeit = JETZT, leer = false } = {}) {   // leer: true = allererster Start
  if (!leer) ls = { "atem.autoBak": { on: true, last: "", ask: HEUTE, snap: "" }, ...ls };
  const ctx = await browser.newContext({
    viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: "de-DE", timezoneId: "Europe/Berlin",
    reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: true,
    storageState: { cookies: [], origins: [{ origin: basis, localStorage: Object.entries(ls).map(([name, v]) => ({ name, value: JSON.stringify(v) })) }] },
  });
  const fehler = [];
  // nichts verlässt den Rechner; ein Aufruf nach außen ist ein Fehler
  await ctx.route(u => u.origin !== basis && /^https?:$/.test(u.protocol), r => { fehler.push("Aufruf nach außen: " + r.request().url()); return r.abort(); });
  const s = await ctx.newPage();
  s.setDefaultTimeout(10000);
  s.on("pageerror", e => fehler.push("Fehler: " + e.message));
  s.on("console", m => { if (m.type() === "error") fehler.push("Konsole: " + m.text()); });
  await s.clock.install({ time: zeit });
  await s.goto(basis + "/");
  const id = x => s.locator("#" + x), tipp = x => (typeof x === "string" ? id(x) : x).tap();
  return {
    s, ctx, fehler, id, tipp,
    text: async x => (await id(x).innerText()).replace(/\s+/g, " ").trim(),
    lies: k => s.evaluate(k => JSON.parse(localStorage.getItem(k)), k),
    tagDaten: async (k = HEUTE) => (await s.evaluate(() => JSON.parse(localStorage.getItem("atem.days")) || {}))[k],
    reiter: async n => { await s.locator("#tabbar button", { hasText: n }).tap(); },
    unter: async n => { await s.locator(".screen.on .seg button", { hasText: new RegExp("^" + n + "$") }).first().tap(); },
    klapp: async name => { const c = s.locator('[data-fold="' + name + '"]'); if (!(await c.evaluate(e => e.classList.contains("open")))) await c.locator(".fh").tap({ position: { x: 20, y: 12 } }); },
    antwort: async t => { await s.locator("#gAskM.on button", { hasText: t }).tap(); },
    neuLaden: () => s.reload(),
  };
}

/* ein Test = eine frische App; am Ende darf nichts in der Konsole stehen */
function pruefe(name, opt, fn) {
  if (!fn) { fn = opt; opt = {}; }
  nodeTest.test(name, { timeout: 60000, skip: opt.nurChromium && MOTOR !== "chromium" ? "braucht CDP, das gibt es nur in Chromium" : false }, async () => {
    const a = await oeffne(typeof opt === "function" ? opt() : opt);
    try { await fn(a); assert.deepEqual(a.fehler, [], "Fehler in der Konsole"); }
    catch (e) {
      if (process.env.BILDER) { fs.mkdirSync(process.env.BILDER, { recursive: true }); await a.s.screenshot({ path: path.join(process.env.BILDER, name.replace(/[^\wäöüß]+/gi, "-") + ".png") }).catch(() => {}); }
      throw e;
    } finally { await a.ctx.close(); }
  });
}

/* Testdaten */
const ci = (o = {}) => Object.assign({ t: 1, s: 10, sleep: 6, wake: 6, energy: 6, mood: 6, work: 0, screen: 0, late: 0, noout: 0, caf: 0, alc: 0, smoke: 0, weed: 0, sick: 0, sickNote: "", bed: 1380, up: 420 }, o);
const atem = (k, rounds = [60, 90]) => ({ id: "a" + k, t: ms(k, "08:00"), rounds });

module.exports = { pruefe, assert, HEUTE, JETZT, MIN, STD, TAG, tag, ms, ci, atem };
