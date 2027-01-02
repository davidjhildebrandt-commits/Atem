"use strict";
const { pruefe, assert, HEUTE, tag, ms } = require("./hilfe.js");

const nem = (id, name, v, o = {}) => ({ id, name, dose: "", rem: 0, v: [Object.assign({ from: tag(10), days: [], times: ["08:00"] }, v)], ...o });
const log = (k, n, tm = "08:00") => ({ id: n + k + tm, n, tm, t: ms(k, tm), name: n });
const alle = [0, 1, 2, 3, 4, 5, 6];
const zeile = (a, n) => a.s.locator("#nemToday .hrow", { hasText: n });

pruefe("NEM: anlegen, abhaken, ändern, entfernen", async a => {
  await a.reiter("Ernährung");
  await a.tipp("nemAdd");
  await a.tipp("nemOk"); assert.equal(await a.text("nemErr"), "Bitte einen Namen eingeben.");
  await a.id("nemName").fill("Testamin"); await a.id("nemDose").fill("1 Kapsel");
  await a.tipp("nemTmAdd");
  await a.tipp("nemOk");
  assert.equal(await a.text("nemSum"), "0 von 2 genommen");
  await zeile(a, "Testamin").first().tap();
  assert.equal(await a.text("nemSum"), "1 von 2 genommen");
  assert.equal(await a.text("nem7"), "100 %", "20:00 Uhr ist noch nicht fällig");
  await zeile(a, "Testamin").nth(1).tap();
  assert.equal(await a.text("nemStreak"), "1");
  await zeile(a, "Testamin").nth(1).tap();
  assert.equal((await a.tagDaten()).nem.length, 1);
  // nur noch montags: heute ist Mittwoch
  await a.s.getByLabel("Testamin bearbeiten").tap();
  for (const d of ["Di", "Mi", "Do", "Fr", "Sa", "So"]) await a.id("nemDays").getByText(d, { exact: true }).tap();
  await a.tipp("nemOk");
  assert.match(await a.text("nemList"), /Testamin 1 Kapsel Mo 08:00, 20:00/);
  await a.s.getByLabel("Testamin bearbeiten").tap();
  await a.tipp("nemDel"); await a.antwort("Entfernen");
  assert.equal(await a.s.locator("#nemList .nemP").count(), 0);
  assert.equal((await a.tagDaten()).nem.length, 1, "Abgehaktes bleibt");
});

pruefe("NEM: Wochentage, alle x Tage, bei Bedarf", { ls: {
  "atem.nems": [nem("Mittwochs", "Mittwochs", { days: [2] }), nem("Montags", "Montags", { days: [0] }), nem("Dritter", "Dritter", { every: 3, a: tag(10) }), nem("Bedarf", "Bedarf", { opt: 1, times: [] })],
  "atem.days": { [tag(2)]: { nem: [log(tag(2), "Dritter"), log(tag(2), "Montags")] } },
} }, async a => {
  await a.reiter("Ernährung");
  assert.equal(await a.text("nemSum"), "0 von 1 genommen");
  assert.equal(await zeile(a, "Mittwochs").count(), 1);
  // alle 3 Tage: zuletzt vorgestern, also morgen wieder
  await a.klapp("nemplan");
  assert.match(await a.text("nemList"), /Dritter alle 3 Tage nächste morgen/);
  await a.s.locator(".nemMore").tap();
  await zeile(a, "Dritter").tap();
  assert.match(await a.text("nemList"), /Dritter alle 3 Tage nächste Sa., 23.1./, "ein Tag früher genommen verschiebt alles Weitere");
  await zeile(a, "Bedarf").tap();
  assert.equal((await a.tagDaten()).nem.length, 2);
  // einen Tag zurück und wieder vor
  await a.tipp("nemPrev"); assert.equal(await a.text("nemDayL"), "Gestern");
  assert.equal(await a.text("nemSum"), "Für diesen Tag ist nichts geplant.");
  await a.tipp("nemNext"); assert.ok(await a.id("nemNext").isDisabled());
});

pruefe("NEM: Uhrzeit ändern, heute schon genommen", { ls: { "atem.nems": [nem("A", "Testamin", { days: alle })], "atem.days": { [HEUTE]: { nem: [log(HEUTE, "A")] } } } }, async a => {
  await a.reiter("Ernährung"); await a.klapp("nemplan");
  assert.equal(await a.text("nemSum"), "1 von 1 genommen");
  await a.s.getByLabel("Testamin bearbeiten").tap(); await a.id("nemTimes").locator("input").fill("09:00"); await a.tipp("nemOk");
  assert.equal(await a.text("nemSum"), "1 von 1 genommen", "nicht noch einmal offen");
});

pruefe("NEM: Serie und Anteil", { ls: {
  "atem.nems": [nem("A", "A", { from: tag(9), days: alle, times: ["08:00", "20:00"] })],
  // gestern bis vor 3 Tagen alles, vor 4 Tagen nur morgens, davor nichts; heute morgens
  "atem.days": Object.fromEntries([0, 1, 2, 3, 4].map(n => [tag(n), { nem: [log(tag(n), "A"), ...(n > 0 && n < 4 ? [log(tag(n), "A", "20:00")] : [])] }])),
} }, async a => {
  await a.reiter("Ernährung");
  assert.equal(await a.text("nemStreak"), "3");
  assert.equal(await a.text("nem7"), "62 %");    // 8 von 13: heute 1/1, 3 × 2/2, 1/2, 2 × 0/2
  assert.equal(await a.text("nem30"), "42 %");   // 8 von 19: seit 10 Tagen im Plan
});

pruefe("NEM: Plan aus Datei", { ls: { "atem.nems": [nem("Z", "Zinkoid", { days: alle })] } }, async a => {
  await a.reiter("Ernährung"); await a.klapp("nemplan");
  const datei = o => a.id("nemFile").setInputFiles({ name: "plan.json", mimeType: "application/json", buffer: Buffer.from(typeof o === "string" ? o : JSON.stringify(o)) });
  await datei("kein json");
  await a.id("nemImpN").getByText("Das ist keine Plan-Datei für NEM.").waitFor();
  await datei({ app: "atem-nems", items: [{ name: "zinkoid", times: ["08:00"] }, { name: "Testamin", dose: "2 g", times: ["07:30"], every: 2, start: 1 }, { name: "Notfall", opt: 1 }] });
  await a.antwort("2 hinzufügen");
  const L = await a.lies("atem.nems");
  assert.deepEqual(L.map(n => n.name), ["Zinkoid", "Testamin", "Notfall"]);
  assert.equal(L[1].v[0].every, 2); assert.equal(L[1].v[0].a, "2027-01-21");
  assert.match(await a.text("nemList"), /Testamin 2 g jeden 2. Tag nächste morgen/);
});

pruefe("NEM: Verpasstes am Folgetag nachholen", { ls: {
  // heute ist Mittwoch, der 20.1.
  "atem.nems": [
    nem("Dienstags", "Dienstags", { days: [1] }), nem("Montags", "Montags", { days: [0] }), nem("Genommen", "Genommen", { days: [1] }),
    nem("Zweimal", "Zweimal", { days: [1], times: ["08:00", "20:00"] }), nem("Vierter", "Vierter", { every: 4, a: tag(9) }), nem("Erster", "Erster", { every: 5, a: tag(1) }),
    nem("Neu", "Neu", { from: HEUTE, days: [1] }), nem("Bedarf", "Bedarf", { opt: 1, times: [] }), nem("Weg", "Weg", { days: [1] }, { end: HEUTE })],
  "atem.days": {
    [tag(1)]: { nem: [log(tag(1), "Genommen"), log(tag(1), "Zweimal")] },
    [tag(2)]: { nem: [] }, [tag(5)]: { nem: [log(tag(5), "Vierter")] } },
} }, async a => {
  await a.reiter("Ernährung");
  const namen = async () => (await a.s.locator("#nemToday .nemG .hrow").allInnerTexts()).map(t => t.replace(/\s+/g, " ").trim());
  assert.deepEqual((await namen()).sort(), ["Dienstags nachholen", "Erster nachholen", "Montags nachholen", "Vierter nachholen", "Zweimal nachholen"]);
  assert.equal(await a.text("nemSum"), "0 von 5 genommen");
  const vorher = await a.text("nem7");
  await a.klapp("nemplan");
  assert.match(await a.text("nemList"), /Vierter alle 4 Tage nächste heute/);
  await zeile(a, "Dienstags").tap(); await zeile(a, "Vierter").tap();
  assert.equal(await a.text("nemSum"), "2 von 5 genommen");
  assert.ok((await namen()).includes("Dienstags nachgeholt"));
  assert.ok((await namen()).includes("Vierter wieder So., 24.1."), "der Abstand zählt ab dem Nachholen");
  assert.notEqual(await a.text("nem7"), vorher);
  // gestern doch genommen und nachgetragen: heute nicht mehr offen
  await a.tipp("nemPrev"); assert.equal(await zeile(a, "Montags").count(), 0, "vergangene Tage bekommen nichts Offenes dazu");
  await zeile(a, "Erster").tap(); await a.tipp("nemNext");
  assert.equal(await zeile(a, "Erster").count(), 0);
});

pruefe("NEM: offenes Nachholen drückt den Anteil nicht", { ls: { "atem.nems": [nem("A", "A", { days: [0] })], "atem.days": { [tag(9)]: { nem: [log(tag(9), "A")] } } } }, async a => {
  await a.reiter("Ernährung");
  assert.equal(await a.text("nem30"), "50 %", "ein verpasster Montag zählt einmal");
});
