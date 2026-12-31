"use strict";
/* Datensicherheit: Einträge gibt es nur auf dem Gerät, deshalb darf nichts still verloren gehen. */
const { pruefe, assert, HEUTE, tag, ms, atem } = require("./hilfe");

const roh = (a, k) => a.s.evaluate(k => localStorage.getItem(k), k);
const lade = (a, o) => a.id("impFile").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(typeof o === "string" ? o : JSON.stringify(o)) });
const einst = async a => { await a.reiter("Profil"); await a.tipp("toProfSet"); };
const drei = { [tag(1)]: { sessions: [atem(tag(1))] }, [tag(2)]: { sessions: [atem(tag(2))] }, [tag(3)]: { sessions: [atem(tag(3))] } };

pruefe("Unlesbare Einträge werden beiseitegelegt, nicht überschrieben", { ls: { "atem.goals": {} } }, async a => {
  await a.s.evaluate(() => localStorage.setItem("atem.days", '{"2027-01-19":{"sess'));
  await a.neuLaden(); await a.s.locator("#tab-checkin.on").waitFor();
  await a.id("gAskM").getByText("Einträge nicht lesbar").waitFor();
  assert.equal(await roh(a, "atem.daysBad"), '{"2027-01-19":{"sess');
});

pruefe("Sicherung auf dem Gerät wird angeboten, wenn alle Einträge fehlen", { ls: { "atem.days": drei } }, async a => {
  await a.s.waitForFunction(k => (JSON.parse(localStorage.getItem("atem.autoBak")) || {}).snap === k, HEUTE);
  await a.s.evaluate(() => { localStorage.removeItem("atem.days"); location.reload(); });
  await a.id("gAskM").getByText("Einträge wiederherstellen?").waitFor();
  await a.antwort("Wiederherstellen");
  await a.s.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem("atem.days")) || {}).length === 3);
});

pruefe("Kaputte Einstellungen verhindern den Start nicht", { ls: { "atem.days": drei, "atem.fastGoal": 7, "atem.ailments": {}, "atem.periods": [null], "atem.features": "x", "atem.custom": { habits: null }, "atem.gymActive": { ex: [null] } } }, async a => {
  for (const r of ["Ernährung", "Training", "Profil"]) await a.reiter(r);
  assert.equal(Object.keys(await a.lies("atem.days")).length, 3);
});

pruefe("Voller Speicher: die Leiste meldet es", async a => {
  await a.s.evaluate(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === "atem.days") throw new DOMException("voll", "QuotaExceededError"); return s.call(this, k, v); }; });
  await a.s.locator("#todayList .hrow", { hasText: "Lesen" }).tap();
  await a.id("abBar").getByText("Speicher voll.").waitFor();
});

pruefe("Backup laden: ganz oder gar nicht", { ls: { "atem.days": drei } }, async a => {
  await einst(a); const vorher = await roh(a, "atem.days");
  for (const x of ["kaputt", { fremd: 1 }, [], { app: "andere", days: { [tag(9)]: { sessions: [atem(tag(9))] } } }]) {
    await lade(a, x); await a.id("impNote").getByText("Es wurde nichts geändert.").waitFor();
    assert.equal(await roh(a, "atem.days"), vorher); await a.id("impNote").evaluate(e => { e.textContent = ""; });
  }
});

pruefe("Altes Backup ergänzt, ersetzt aber keine neueren Listen", { ls: { "atem.days": drei, "atem.bw": [{ d: tag(1), kg: 71 }] } }, async a => {
  await einst(a); const neu = a.s.waitForEvent("load");
  await lade(a, { app: "atem", v: 4, days: { [tag(9)]: { sessions: [atem(tag(9))] } }, ls: { "atem.bw": [{ d: tag(9), kg: 73 }] } }); await neu;
  assert.deepEqual((await a.lies("atem.bw")).map(x => x.kg), [73, 71]);
  assert.equal(Object.keys(await a.lies("atem.days")).length, 4);
});

pruefe("Backup mit eingeschleustem Code bleibt wirkungslos", async a => {
  await einst(a); const boese = '#fff"/><img src=x onerror="window.BOESE=1">', neu = a.s.waitForEvent("load");
  await lade(a, { app: "atem", v: 4, days: drei, ls: { "atem.custom": { habits: [{ id: 'cu"><img src=x onerror="window.BOESE=1">', name: boese, color: boese, sub: boese, goal: 7 }], marks: [] } } }); await neu;
  await a.reiter("Profil"); await a.s.waitForTimeout(300);
  assert.equal(await a.s.evaluate(() => window.BOESE), undefined); assert.equal(await a.s.locator('img[src="x"]').count(), 0);
});

pruefe("Löschen fragt nach, Abbrechen behält den Eintrag", { ls: { "atem.days": { [HEUTE]: { cold: [{ id: "k", t: ms(HEUTE, "07:00"), sec: 90, type: "Dusche" }] } } } }, async a => {
  await a.reiter("Wim Hof"); await a.unter("Kälte");
  const l = a.s.locator("#tab-kalt .card.fold", { hasText: "Letzte Einheiten" }); await l.locator(".fh").tap({ position: { x: 20, y: 12 } });
  await l.getByText("Löschen").tap(); await a.antwort("Abbrechen"); assert.equal((await a.tagDaten()).cold.length, 1);
  await l.getByText("Löschen").tap(); await a.antwort("Löschen"); assert.equal(await a.tagDaten(), undefined);
});

pruefe("Erster Start: Einführung lässt sich beenden", { leer: true }, async a => {
  await a.s.locator("#tour.on").waitFor(); await a.s.keyboard.press("Escape");
  await a.s.locator("#tour.on").waitFor({ state: "detached" }).catch(() => {}); assert.ok(!(await a.id("tour").isVisible()));
  await a.neuLaden(); assert.ok(!(await a.id("tour").isVisible()));
});

pruefe("Mitternacht: ein begonnener Check-in bleibt stehen", { zeit: ms(HEUTE, "23:59") }, async a => {
  const f = a.s.locator("#ciFormCard .seg button", { hasText: /^Ja$/ }).last(); await f.tap();
  await a.s.clock.runFor(3 * 6e4); assert.ok(await a.s.locator("#ciFormCard .seg button.on", { hasText: /^Ja$/ }).count() > 0);
});

pruefe("Mitternacht: Abhaken landet auf dem neuen Tag", { zeit: ms(HEUTE, "23:59") }, async a => {
  await a.s.clock.runFor(3 * 6e4); await a.s.locator("#todayList .hrow", { hasText: "Lesen" }).tap();
  assert.deepEqual(Object.keys(await a.lies("atem.days")), [tag(-1)]);
});

pruefe("Mobility ohne eigenen Plan eintragen", async a => {
  await a.reiter("Training"); await a.unter("Mobility"); await a.s.locator(".screen.on button:visible", { hasText: "Einheit nachtragen" }).first().tap();
  await a.s.locator(".modal.on .pbtn.org").tap();
  assert.equal((await a.tagDaten()).gym[0].plan, "S");
});
