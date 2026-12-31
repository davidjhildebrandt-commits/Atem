"use strict";
const fs = require("node:fs");
const { pruefe, assert, HEUTE, tag, ms, ci, atem } = require("./hilfe.js");

const oeffnen = async a => { await a.reiter("Profil"); await a.tipp("toProfSet"); };
const schalter = (a, n) => a.s.locator("#featList .featRow").filter({ has: a.s.locator("b", { hasText: new RegExp("^" + n + "$") }) });
const ziel = (a, n) => a.s.locator("#goalList .goalRow").filter({ has: a.s.locator("b", { hasText: new RegExp("^" + n + "$") }) });

pruefe("Jede Funktion aus- und einschalten", async a => {
  await oeffnen(a);
  const leiste = () => a.s.locator("#tabbar button:visible").allInnerTexts();
  for (const n of ["Atemübung", "Kälte", "NEM", "Fasten", "Training", "Infrarot", "Lesen", "Journaling"]) {
    await schalter(a, n).tap();
    assert.equal(await schalter(a, n).getAttribute("aria-checked"), "false", n);
    assert.equal(await a.text("featSum"), "7 von 8 aktiv");
    // jeder Reiter lässt sich weiter öffnen
    for (const b of await a.s.locator("#tabbar button:visible").all()) { await b.tap(); assert.equal(await a.s.locator(".screen.on").count(), 1); }
    await a.reiter("Check-in");
    if (["Atemübung", "Kälte", "Infrarot", "Lesen", "Journaling"].includes(n)) assert.equal(await a.s.locator("#todayList .nm", { hasText: n }).count(), 0, n);
    if (n === "Atemübung") assert.ok((await leiste()).includes("Kälte"), "nur noch Kälte: der Reiter heißt so");
    if (n === "Training") assert.ok(!(await leiste()).includes("Training"));
    await oeffnen(a); await schalter(a, n).tap();
  }
  assert.equal(await a.text("featSum"), "alle aktiv");
  for (const n of ["Atemübung", "Kälte", "NEM", "Fasten", "Training", "Infrarot", "Lesen", "Journaling"]) await schalter(a, n).tap();
  assert.deepEqual(await leiste(), ["Check-in", "Profil"]);
  await a.neuLaden(); assert.deepEqual(await leiste(), ["Check-in", "Profil"]);
  await a.reiter("Profil");
});

pruefe("Trainingsbereiche einzeln ausschalten, einer bleibt an", async a => {
  await a.reiter("Training"); await a.tipp("gSetBtn");
  for (const n of ["Gym", "EMOM", "Mobility", "HIIT"]) await a.id("tSubList").locator(".featRow", { hasText: n }).first().tap();
  assert.ok(await a.id("tSubList").locator(".featRow", { hasText: "Zone 2" }).isDisabled());
  await a.s.locator("#gSetOk").tap();
  assert.ok(await a.id("gSubZ2").isVisible());
});

pruefe("Archivieren: Verlauf bleibt im Profil", { ls: { "atem.days": { [tag(1)]: { small: [{ id: "l", h: "lesen", t: ms(tag(1)) }] } } } }, async a => {
  await oeffnen(a);
  await schalter(a, "Lesen").tap(); await a.antwort("Archivieren");
  assert.equal(await a.s.locator('#cbBox [data-h="lesen"]').count(), 1);
  await schalter(a, "Lesen").tap(); await schalter(a, "Lesen").tap(); await a.antwort("Überall ausblenden");
  await a.tipp("setBack");
  assert.equal(await a.s.locator('#cbBox [data-h="lesen"]').count(), 0);
  assert.equal((await a.tagDaten(tag(1))).small.length, 1, "Einträge bleiben gespeichert");
});

pruefe("Ziele: ändern und festschreiben", async a => {
  await oeffnen(a);
  await a.s.getByLabel("Atemübung seltener", { exact: true }).tap();
  await a.s.getByLabel("Zone 2 öfter", { exact: true }).tap();
  assert.deepEqual(await a.lies("atem.goals"), { atem: 6, z2: 2 });
  assert.match(await ziel(a, "Atemübung").innerText(), /6× pro Woche/);
  await a.s.getByLabel("Atemübung festschreiben", { exact: true }).tap();
  await a.id("perBody").getByText("2 Wo.", { exact: true }).tap(); await a.tipp("perOk");
  assert.match(await ziel(a, "Atemübung").innerText(), /fest bis 2\. Februar/);
  assert.equal(await a.s.getByLabel("Atemübung seltener", { exact: true }).count(), 0);
  await a.s.locator("#perBox .perNow").tap(); await a.tipp("perStop"); await a.antwort("Beenden"); await a.tipp("perResOk");
  assert.equal(await a.s.getByLabel("Atemübung seltener", { exact: true }).count(), 1);
});

/* 14 Tage 5.–18.1., Ziel 7×: 7 Tage erreicht = 50 %, Vorschlag 4× (Schnitt 3,5 pro Woche) */
pruefe("Ziel-Periode: Auswertung und Vorschlag", { ls: { "atem.periods": [{ id: "p", from: tag(15), to: tag(2), goals: { atem: 7 }, fg: 16 }], "atem.days": Object.fromEntries([2, 3, 4, 5, 6, 7, 8].map(n => [tag(n), { sessions: [atem(tag(n))] }])) } }, async a => {
  await a.reiter("Profil");
  await a.id("perCard").getByText("Auswertung ansehen").tap();
  assert.match(await a.text("perResB"), /50 % deines Ziels erreicht.*7\/14.*senken auf 4× pro Woche/);
  await a.tipp("perApply");
  assert.deepEqual(await a.lies("atem.goals"), { atem: 4 });
  assert.ok(!(await a.id("perCard").isVisible()));
});

pruefe("Eigenes Habit: anlegen, abhaken, umbenennen, löschen", async a => {
  await oeffnen(a);
  await a.tipp("cuAddH"); await a.tipp("cuOk"); assert.equal(await a.text("cuErr"), "Bitte gib einen Namen ein.");
  const name = a.id("cuBody").locator("input").first();
  await name.fill("lesen"); await a.tipp("cuOk"); assert.equal(await a.text("cuErr"), "Diesen Namen gibt es schon.");
  await name.fill("Spazieren <b>"); await a.tipp("cuOk");
  await a.reiter("Check-in"); await a.s.locator("#todayList .hrow", { hasText: "Spazieren <b>" }).tap();
  assert.equal((await a.tagDaten()).small.length, 1);
  await oeffnen(a);
  assert.equal(await ziel(a, "Spazieren <b>").count(), 1);
  await a.id("cuHabits").getByText("Bearbeiten").tap(); await name.fill("Gehen"); await a.tipp("cuOk");
  await a.neuLaden(); await a.reiter("Check-in");
  assert.equal(await a.s.locator("#todayList .hrow", { hasText: "Gehen" }).locator(".chk.on").count(), 1);
  await oeffnen(a); await a.id("cuHabits").getByText("Bearbeiten").tap(); await a.tipp("cuDel"); await a.antwort("Endgültig löschen");
  assert.equal(await a.tagDaten(), undefined); assert.deepEqual((await a.lies("atem.custom")).habits, []);
});

pruefe("Backup: speichern und auf leerem Gerät laden", { ls: { "atem.goals": { atem: 5 }, "atem.nems": [{ id: "n", name: "Testamin", dose: "", rem: 0, v: [{ from: tag(5), days: [0, 1, 2, 3, 4, 5, 6], times: ["08:00"] }] }], "atem.days": { [HEUTE]: { checkin: ci() }, [tag(1)]: { sessions: [atem(tag(1))], fast: [{ id: "f", kind: "if", t: ms(tag(2), "20:00"), end: ms(tag(1)), goal: 16 }] } } } }, async a => {
  await oeffnen(a);
  await a.s.evaluate(() => { navigator.canShare = undefined; });
  const [dl] = await Promise.all([a.s.waitForEvent("download"), a.tipp("expBtn")]);
  assert.equal(dl.suggestedFilename(), "habits-backup-" + HEUTE + ".json");
  const datei = fs.readFileSync(await dl.path()), vorher = await a.lies("atem.days");
  await a.s.evaluate(() => { localStorage.clear(); localStorage.setItem("atem.tour", '"done"'); location.reload(); }); await a.s.waitForLoadState();
  await a.antwort("Später");   // die Sicherung auf dem Gerät wird angeboten, hier geht es um die Datei
  await oeffnen(a);
  const laden = b => a.id("impFile").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: b });
  await laden(Buffer.from("kaputt")); await a.id("impNote").getByText("Das ist kein lesbares Backup dieser App.").waitFor();
  const neu = a.s.waitForEvent("load"); await laden(datei);
  await a.id("impNote").getByText("3 Einträge importiert.").waitFor(); await neu;
  assert.deepEqual(await a.lies("atem.days"), vorher);
  assert.deepEqual(await a.lies("atem.goals"), { atem: 5 }); assert.equal((await a.lies("atem.nems"))[0].name, "Testamin");
});

pruefe("Backup-Hinweis kommt nicht vor den ersten Einträgen", { ls: { "atem.autoBak": { on: true, last: "", ask: "", snap: "" } } }, async a => {
  await a.reiter("Profil"); assert.ok(!(await a.id("abBar").isVisible()));
});

pruefe("Backup-Hinweis: schließen, eine Woche Ruhe", { ls: { "atem.autoBak": { on: true, last: "", ask: "", snap: "" }, "atem.days": { [tag(1)]: { checkin: ci() }, [tag(2)]: { checkin: ci() }, [tag(3)]: { checkin: ci() } } } }, async a => {
  await a.tipp("abX"); await a.id("abBar").waitFor({ state: "hidden" });
  await a.neuLaden(); await a.reiter("Profil"); assert.ok(!(await a.id("abBar").isVisible()));
});

pruefe("Backup-Hinweis verdeckt keinen Knopf", { ls: { "atem.autoBak": { on: true, last: "", ask: "", snap: "" }, "atem.days": { [tag(1)]: { checkin: ci() }, [tag(2)]: { checkin: ci() }, [tag(3)]: { checkin: ci() } } } }, async a => {
  await a.id("abBar").waitFor();
  await oeffnen(a);
  await a.s.locator("#settings").evaluate(e => { e.scrollTop = e.scrollHeight; });
  const k = await a.id("abListBtn").boundingBox(), b = await a.id("abBar").boundingBox();
  assert.ok(k.y + k.height <= b.y, "der letzte Knopf liegt ganz nach unten gescrollt unter dem Hinweis");
});

/* Aufrufe in alle Ansichten mit alten, unvollständigen Daten */
pruefe("Alte Daten bleiben lesbar", { ls: { "atem.features": { "training.timer": true }, "atem.days": {
  "2026-06-01": { sessions: [{ id: "a", t: ms("2026-06-01"), rounds: [30] }] }, "2026-06-02": { ice: [{ id: 5, t: ms("2026-06-02"), sec: 120, temp: 4 }] },
  "2026-06-03": { checkin: { sleep: 4, wake: 3, energy: 5, mood: 2, out: 1 } }, "2026-06-04": { train: [{ id: "t", t: ms("2026-06-04"), name: "Calisthenics EMOM", sec: 600 }] } } } }, async a => {
  const d = await a.lies("atem.days");
  assert.equal(d["2026-06-02"].cold[0].type, "Eisbad"); assert.equal(d["2026-06-03"].checkin.energy, 10); assert.equal(d["2026-06-03"].checkin.noout, 0);
  for (const r of ["Atem", "Ernährung", "Training", "Profil"]) await a.reiter(r);
  await a.reiter("Training"); await a.unter("EMOM");
  assert.match(await a.text("ivList"), /Calisthenics EMOM/);
});

/* Neutrale Voreinstellungen nur für neue Nutzer; ein volles Backup ohne atem.neu bringt die alten zurück */
const vorgaben = a => a.s.evaluate(() => { document.getElementById("gSetBtn").click(); document.getElementById("gSetM").classList.remove("on"); return { fragen: document.getElementById("ciFormCard").innerText.match(/geraucht|gekifft|Alkohol/g), hiit: JSON.parse(localStorage.getItem("emom.cfgs")).hiit.name, natron: [...document.querySelectorAll("#tfSet button")].find(b => b.textContent.includes("Kaisernatron")).getAttribute("aria-checked") === "true" }; });
pruefe("Voreinstellungen: neu neutral, nach altem Backup wie bisher", { leer: true }, async a => {
  await a.s.locator("#tour.on").waitFor(); await a.s.keyboard.press("Escape");
  assert.deepEqual(await vorgaben(a), { fragen: ["Alkohol"], hiit: "HIIT", natron: false });
  await a.neuLaden(); assert.deepEqual((await vorgaben(a)).fragen, ["Alkohol"]);
  await oeffnen(a); const neu = a.s.waitForEvent("load");
  await a.id("impFile").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "atem", v: 4, days: { [tag(1)]: { sessions: [atem(tag(1))] } }, ls: { "emom.cfgs": { hiit: { name: "Park HIIT", work: 40, rest: 50, rounds: 3, ex: [{ n: "Burpees" }] }, emom: { name: "EMOM", work: 40, rest: 20, rounds: 5, ex: [{ n: "Dips" }] } } } })) });
  await neu; await a.reiter("Check-in");
  assert.deepEqual(await vorgaben(a), { fragen: ["Alkohol", "geraucht", "gekifft"], hiit: "Park HIIT", natron: true });
});

pruefe("Voreinstellungen: wer die App schon nutzt, behält alles", { ls: { "atem.days": { [tag(1)]: { checkin: ci() } } } }, async a => {
  assert.deepEqual(await vorgaben(a), { fragen: ["Alkohol", "geraucht", "gekifft"], hiit: "Park HIIT", natron: true });
});
