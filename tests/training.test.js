"use strict";
const { pruefe, assert, HEUTE, JETZT, tag, ms } = require("./hilfe.js");

const EN = (z, sep = ",") => ["Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE", ...z].join("\n");
const en = (k, wo, ex, satz, kg, wdh, km = 0, sek = 0) => `${k} 17:00:00,"${wo}",1h 5m,"${ex}",${satz},${kg},${wdh},${km},${sek},"","",`;
const DE = z => ["Workout-Nr.;Datum;Name des Workouts;Dauer (Sek.);Name der Übung;Reihenfolge festlegen;Gewicht (kg);Wiederh.;RPE;Entfernung (Meter);Sekunden;Notizen;Workout-Notizen", ...z].join("\r\n");
const de = (nr, k, wo, ex, satz, kg, wdh, m = "", sek = "") => `"${nr}";"${k} 18:00:00";"${wo}";"3600";"${ex}";"${satz}";"${kg}";"${wdh}";"";"${m}";"${sek}";"";""`;
const lade = async (a, csv) => { await a.id("gMyFile").setInputFiles({ name: "strong.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }); };
const kachel = (a, n) => a.s.locator("#ovGym .poT", { hasText: n });

pruefe("Strong-Import, englisch: Vorschau, Übernahme, nichts doppelt, Overload", async a => {
  const csv = EN([
    en(tag(70), "Oberkörper", "Bench Press (Barbell)", 1, 60, 5),
    en(tag(3), "Oberkörper", "Bench Press (Barbell)", "W", 100, 10),
    en(tag(3), "Oberkörper", "Bench Press (Barbell)", 1, 66, 5),
    en(tag(3), "Oberkörper", "Bench Press (Barbell)", "Rest Timer", 0, 0, 0, 120),
    en(tag(3), "Oberkörper", "Bench Press (Barbell)", 2, 60, 6),
    en(tag(3), "Oberkörper", "Plank", 1, 0, 0, 0, 90),
  ]);
  await a.reiter("Training");
  await lade(a, csv);
  await a.id("scM").waitFor();
  assert.match(await a.text("scSum"), /^2 Workouts vom 11\.11\.2026 bis 17\.1\.2027 gefunden, davon 2 neu\.$/);
  await a.tipp("scGo");
  assert.equal(await a.text("gMyNote"), "2 Workouts aus Strong übernommen.");
  const g = (await a.tagDaten(tag(3))).gym[0];
  assert.equal(g.end - g.t, 65 * 6e4);
  assert.deepEqual(g.ex, [{ x: "s:Bench Press (Barbell)", nc: false, sets: [{ w: 66, r: 5 }, { w: 60, r: 6 }] }, { x: "s:Plank", nc: false, sets: [{ sec: 90 }] }], "ohne Aufwärmsatz und Pause");
  // geschätztes 1RM: 60 × (1 + 5/30) = 70, 66 × (1 + 5/30) = 77 → +10 %
  assert.match(await kachel(a, "Bench Press").innerText(), /\+10 %/);
  assert.match(await a.text("gWk"), /^Diese Woche 0 Workouts/);
  await kachel(a, "Bench Press").tap();
  assert.ok(await a.id("gExM").isVisible()); await a.tipp("gExOk"); await a.id("gExM").waitFor({ state: "hidden" });
  // dieselbe Datei noch einmal
  await lade(a, csv); await a.id("scSum").getByText("davon 0 neu").waitFor(); await a.tipp("scGo");
  assert.equal((await a.tagDaten(tag(3))).gym.length, 1);
});

pruefe("Strong-Import, deutsch: Komma, Meter, Mobility, Workouts auswählen", async a => {
  await a.reiter("Training");
  await lade(a, "\ufeff" + DE([
    de(1, tag(1), "Beine", "Kniebeuge (Langhantel)", 1, "82,5", 8), de(1, tag(1), "Beine", "Laufen", 1, 0, 0, 2500, 900),
    de(2, tag(2), "Dehnen", "Hüftbeuger", 1, 0, 0, "", 60), de(3, tag(8), "Arme", "Curls", 1, "12,5", 10),
  ]));
  await a.id("scM").waitFor();
  await a.id("scList").locator(".hrow", { hasText: "Arme" }).tap();
  await a.tipp("scGo");
  const g = (await a.tagDaten(tag(1))).gym[0];
  assert.deepEqual(g.ex.map(e => e.sets), [[{ w: 82.5, r: 8 }], [{ km: 2.5, sec: 900 }]]);
  assert.equal((await a.tagDaten(tag(2))).gym[0].plan, "S", "Dehnen zählt als Mobility");
  assert.match(await a.text("gWk"), /^Diese Woche 1 Workout,/);
  assert.equal(await kachel(a, "Curls").count(), 0, "abgewähltes Workout");
  assert.equal(await kachel(a, "Kniebeuge").count(), 1);
});

pruefe("Fitnessstudios: eigenes Progressive Overload je Studio", async a => {
  const B = "Bench Press (Barbell)", csv = EN([
    en(tag(40), "Push", B, 1, 200, 5),                       // ohne Studio
    en(tag(30), "Push @ Halle Nord", B, 1, 60, 5),
    en(tag(20), "Push @ Eisenhaus", B, 1, 100, 5),
    en(tag(12), "Push – halle nord", B, 1, 66, 5),           // andere Schreibweise, Studio schon bekannt
    en(tag(10), "Arme (@Eisenhaus)", B, 1, 90, 5),           // anderes Workout, gleiches Studio: zählt zusammen
    en(tag(9), "Arme (@Eisenhaus)", "Curls", 1, 10, 5),
  ]);
  await a.reiter("Training");
  await lade(a, csv); await a.id("scM").waitFor(); await a.tipp("scGo");
  const koepfe = () => a.s.locator("#ovGym .gStd").allInnerTexts();
  assert.deepEqual(await koepfe(), ["Eisenhaus", "Halle Nord", "Ohne Studio"]);
  assert.deepEqual(await a.s.locator("#ovGym .gStH").allInnerTexts(), ["Arme", "Push", "Push", "Push"]);
  const T = kachel(a, "Bench Press");
  assert.match(await T.nth(0).innerText(), /−10 %/); assert.match(await T.nth(1).innerText(), /\+10 %/); assert.match(await T.nth(2).innerText(), /1 Workout/);
  await T.nth(1).tap();
  assert.equal(await a.text("gExS"), "Halle Nord"); assert.equal(await a.s.locator("#gExB .gDx").count(), 2, "nur Sätze aus diesem Studio");
  await a.tipp("gExOk"); await a.id("gExM").waitFor({ state: "hidden" });
  // Workout ohne @ von Hand zuordnen
  await a.tipp("poPick"); await a.id("scList").getByText("Fitnessstudio zuordnen").tap();
  await a.s.getByLabel("Studio für Push", { exact: true }).fill("halle-nord"); await a.tipp("scGo");
  assert.deepEqual(await a.lies("atem.stdMap"), { push: "halle-nord" });
  assert.deepEqual(await koepfe(), ["Eisenhaus", "Halle Nord"]);
  assert.match(await kachel(a, "Bench Press").nth(1).innerText(), /−67 %/);
  await a.neuLaden(); await a.reiter("Training"); assert.deepEqual(await koepfe(), ["Eisenhaus", "Halle Nord"]);
});

pruefe("Fitnessstudios: in Strong umbenanntes Workout bekommt den neuen Namen, nichts doppelt", async a => {
  await a.reiter("Training");
  await lade(a, EN([en(tag(3), "Push", "Bench Press (Barbell)", 1, 60, 5)])); await a.id("scM").waitFor(); await a.tipp("scGo");
  assert.equal(await a.s.locator("#ovGym .gStd").count(), 0, "ohne Studio keine Überschrift");
  await lade(a, EN([en(tag(3), "Push @ Halle Nord", "Bench Press (Barbell)", 1, 60, 5)])); await a.id("scSum").getByText("davon 0 neu").waitFor();
  assert.equal(await a.id("scList").locator(".hrow").count(), 1); await a.tipp("scGo");
  const g = (await a.tagDaten(tag(3))).gym; assert.equal(g.length, 1); assert.equal(g[0].name, "Push @ Halle Nord");
  assert.equal(await a.text("gMyNote"), "0 Workouts aus Strong übernommen. 1 Workout hat den neuen Namen aus Strong.");
  assert.deepEqual(await a.s.locator("#ovGym .gStd").allInnerTexts(), ["Halle Nord"]);
});

pruefe("Strong-Import: falsche Dateien", async a => {
  await a.reiter("Training");
  await lade(a, "Name;Preis\nApfel;1"); await a.id("gMyNote").getByText("Das sieht nicht nach einem Strong-Export aus").waitFor();
  await lade(a, EN([])); await a.id("gMyNote").getByText("keine Workouts gefunden").waitFor();
  assert.ok(!(await a.id("scM").isVisible()));
});

const plan = { v: 5, ex: { katze: { n: "Katze-Kuh", k: "time" }, hang: { n: "Aktiver Hang", k: "hold" }, dips: { n: "Dips", k: "plus" } }, plans: [
  { id: "S", name: "Routine", ex: [{ x: "katze", s: 1, p: 0 }, { x: "hang", s: 2, band: "30 s", p: 30 }] }, { id: "E", name: "EMOM", ex: [{ x: "dips", s: 5, p: 0 }] }] };

pruefe("Mobility: Routine durchführen und nachtragen", { ls: { "atem.plan": plan, "atem.planV": 5 } }, async a => {
  await a.reiter("Training"); await a.unter("Mobility");
  await a.id("gStrPlans").getByText("Starten").tap();
  await a.s.locator("#grList .ck").nth(0).tap();
  await a.s.getByLabel("Satz 1 Sekunden").fill("35"); await a.s.locator("#grList .ck").nth(1).tap();
  assert.ok(await a.s.locator("#grRestChip.on").isVisible(), "Pausentimer läuft");
  await a.neuLaden(); await a.reiter("Training");   // laufende Einheit übersteht das Schließen
  await a.tipp("grFin"); await a.antwort("Offene Sätze verwerfen");
  await a.tipp("gSumOk"); await a.id("gSumM").waitFor({ state: "hidden" });
  assert.deepEqual((await a.tagDaten()).gym[0].ex.map(e => e.sets), [[{ sec: 30 }], [{ sec: 35 }]]);
  await a.klapp("strhist"); await a.tipp("gStrAdd");
  await a.id("gAddWhen").fill(tag(1) + "T08:00"); await a.id("gAddDur").fill("20"); await a.tipp("gAddOk");
  assert.equal(await a.text("gStrWk"), "Mobility diese Woche an 2 Tagen.");
  // abbrechen speichert nichts
  await a.id("gStrPlans").getByText("Starten").tap(); await a.tipp("grCancel"); await a.antwort("Workout abbrechen");
  assert.equal((await a.tagDaten()).gym.length, 1); assert.equal(await a.lies("atem.gymActive"), null);
});

pruefe("HIIT: Timer bis zum Ende, eintragen", async a => {
  await a.reiter("Training"); await a.unter("Cardio");
  await a.s.locator('[data-edit="rounds"]').tap(); await a.tipp("t-eMinus"); await a.id("t-sEdit").getByText("Fertig").tap();
  await a.tipp("t-play");
  assert.ok(!(await a.id("tabbar").isVisible()));
  await a.s.clock.fastForward(12000);
  assert.equal(await a.text("t-phase"), "Belastung");
  await a.tipp("t-pause2"); assert.equal(await a.text("t-phase"), "Angehalten");
  await a.s.clock.fastForward(600000); await a.tipp("t-pause2");
  assert.equal(await a.text("t-phase"), "Belastung", "Pause zählt nicht mit");
  await a.s.clock.fastForward(600000);
  await a.tipp("trHiit");
  const x = (await a.tagDaten()).train[0];
  assert.equal(x.mode, "hiit"); assert.equal(x.sec, 6 * 40 + 5 * 50);
  assert.match(await a.text("ivList"), /HIIT ?Park HIIT · 8:10 min/);
});

pruefe("EMOM: Wiederholungen speichern, Overload; früher Abbruch zählt nicht", { ls: { "atem.plan": plan, "atem.planV": 5, "emom.presetV": 1, "emom.mode": "emom", "emom.cfgs": { emom: { name: "EMOM", work: 40, rest: 20, rounds: 2, ex: [{ n: "Dips" }] }, hiit: { name: "HIIT", work: 20, rest: 10, rounds: 1, ex: [{ n: "Sprint" }] } },
  "atem.days": { [tag(7)]: { gym: [{ id: "e", t: ms(tag(7)), end: ms(tag(7)) + 12e4, plan: "E", name: "EMOM", ex: [{ x: "dips", nc: false, sets: [{ r: 8 }, { r: 8 }] }] }] } } } }, async a => {
  await a.reiter("Training"); await a.unter("EMOM");
  await a.tipp("t-play"); await a.s.clock.fastForward(20000); await a.tipp("t-stop");
  assert.ok(!(await a.id("emRepM").isVisible()));
  await a.tipp("t-play"); await a.s.clock.fastForward(200000);
  await a.id("emRepL").getByText("letztes Mal 8 · 8").waitFor();
  await a.id("emRepL").getByText("+", { exact: true }).tap();
  await a.s.getByLabel("Dips Runde 2").fill("7");
  await a.tipp("emRepOk");
  const d = await a.tagDaten();
  assert.equal(d.train.length, 1); assert.equal(d.train[0].sec, 100);
  assert.deepEqual(d.gym[0].ex, [{ x: "dips", nc: false, sets: [{ r: 9 }, { r: 7 }] }]);
  assert.match(await a.s.locator("#ovEmom .poT").innerText(), /±0 %/);   // 16 gegen 16 Wdh.
});

pruefe("Zone 2: eintragen, ändern, Fortschritt", { ls: { "atem.days": { [tag(7)]: { z2: [{ id: "z", t: ms(tag(7)), km: 15, sec: 3600 }] } } } }, async a => {
  await a.reiter("Training"); await a.unter("Cardio"); await a.unter("Zone 2");
  await a.tipp("z2Ok"); assert.equal(await a.text("z2Err"), "Bitte Dauer oder Strecke eintragen.");
  await a.id("z2Min").fill("60"); await a.id("z2Km").fill("18,5"); await a.tipp("z2Ok");
  let z = (await a.tagDaten()).z2[0]; assert.equal(z.km, 18.5); assert.equal(z.sec, 3600);
  await a.klapp("z2list");
  assert.match(await a.text("z2List"), /1 h 0 min · 18,5 km · 18,5 km\/h/);
  assert.match(await a.s.locator("#ovZ2 .poT").first().innerText(), /\+23 %/);   // 15 → 18,5 km
  await a.id("z2List").getByText("Bearbeiten").first().tap();
  await a.id("edBody").getByLabel("Strecke in km").fill("18"); await a.tipp("edSave");
  z = (await a.tagDaten()).z2[0]; assert.equal(z.km, 18);
  assert.equal(await a.text("z2Wk"), "Zone 2 diese Woche an 1 Tag, Ziel 1× pro Woche.");
});
