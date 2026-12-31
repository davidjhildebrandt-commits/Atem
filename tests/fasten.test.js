"use strict";
const { pruefe, assert, HEUTE, JETZT, STD, tag, ms, ci } = require("./hilfe.js");

const fast = (n, von, bis, o = {}) => { const e = tag(n), s = tag(n + 1); return [e, { fast: [Object.assign({ id: "f" + n, kind: "if", t: ms(s, von), end: ms(e, bis), goal: 16 }, o)] }]; };
const fasten = async (a, wasser) => { await a.reiter("Ernährung"); await a.unter("Fasten"); if (wasser) await a.unter("Wasser"); };

pruefe("Fasten: starten, Beginn ändern, beenden", async a => {
  await fasten(a);
  await a.tipp("fGoIF");
  assert.equal(await a.text("fGoIF"), "Fasten beenden");
  assert.ok(await a.id("fBadge").isVisible());
  await a.tipp("fAltIF");
  await a.id("fEdStart").fill(tag(1) + "T17:00"); await a.tipp("fEdOk");
  await a.neuLaden(); await fasten(a);
  assert.match(await a.s.locator("#fRingIF .tm").innerText(), /^17:0\d:\d\d$/);
  await a.tipp("fGoIF"); await a.id("fEdEnd").fill(HEUTE + "T09:30"); await a.tipp("fEdOk");
  const f = (await a.tagDaten()).fast[0];
  assert.equal(f.end - f.t, 16.5 * STD); assert.equal(f.goal, 16);
  assert.equal(await a.lies("atem.fastActive"), null);
  assert.equal(await a.text("fStreak"), "1"); assert.equal(await a.text("fAvgF"), "16:30 h");
});

pruefe("Fasten: vergessener Start", { ls: { "atem.days": Object.fromEntries([fast(1, "20:00", "12:00")]) } }, async a => {
  await fasten(a);
  assert.equal(await a.s.locator("#fRingIF .tm").innerText(), "offen");
  assert.equal(await a.text("fGoIF"), "Nachtragen");
  await a.tipp("fGoIF");
  assert.equal(await a.id("fEdStart").inputValue(), tag(1) + "T20:00", "Vorschlag: 8 h nach der ersten Mahlzeit");
  assert.equal(await a.id("fEdEnd").inputValue(), "");
  await a.tipp("fEdOk");
  assert.equal((await a.lies("atem.fastActive")).start, ms(tag(1), "20:00"));
  assert.match(await a.s.locator("#fRingIF .tm").innerText(), /^14:0\d:\d\d$/);
});

pruefe("Fasten: Überlappung, falsche Zeiten, bearbeiten, löschen", { ls: { "atem.days": Object.fromEntries([fast(1, "20:00", "12:00")]) } }, async a => {
  await fasten(a);
  await a.klapp("flistif"); await a.tipp("fAddIF");
  await a.id("fEdStart").fill(tag(1) + "T11:00"); await a.id("fEdEnd").fill(tag(1) + "T23:00"); await a.tipp("fEdOk");
  assert.match(await a.text("fEdErr"), /^Da ist schon ein Fasten eingetragen: .*20:00 bis gestern, 12:00\.$/);
  await a.id("fEdEnd").fill(tag(1) + "T10:00"); await a.tipp("fEdOk");
  assert.equal(await a.text("fEdErr"), "Das Ende muss nach dem Beginn liegen.");
  await a.id("fEdEnd").fill("2027-01-20T18:00"); await a.tipp("fEdOk");
  assert.notEqual(await a.text("fEdErr"), "");
  // Beginn gleich Ende des vorigen ist erlaubt
  await a.id("fEdStart").fill(tag(1) + "T12:00"); await a.id("fEdEnd").fill(tag(1) + "T23:00"); await a.tipp("fEdOk");
  assert.equal((await a.tagDaten(tag(1))).fast.length, 2);
  const neu = a.id("fListIF").locator(".sess").first();
  await neu.getByText("Bearbeiten").tap(); await a.id("fEdEnd").fill(HEUTE + "T06:00"); await a.tipp("fEdOk");
  assert.equal((await a.tagDaten()).fast[0].end, ms(HEUTE, "06:00")); assert.equal((await a.tagDaten(tag(1))).fast.length, 1);
  await neu.getByText("Löschen").tap(); await a.antwort("Löschen");
  assert.equal(await a.tagDaten(), undefined);
});

pruefe("Fasten: Serie, Mittelwerte, Wochenziel", { ls: {
  // Ende heute 09:00 (17 h), gestern 12:00 (16 h), vorgestern 10:00 (14 h, Ziel verfehlt), davor 12:00 (16 h)
  "atem.days": Object.fromEntries([fast(0, "16:00", "09:00"), fast(1, "20:00", "12:00"), fast(2, "20:00", "10:00"), fast(3, "20:00", "12:00")]),
} }, async a => {
  await fasten(a);
  assert.equal(await a.text("fStreak"), "2"); assert.equal(await a.text("fBest"), "Rekord 2 Tage");
  assert.equal(await a.text("fAvgF"), "15:45 h");   // (17 + 16 + 14 + 16) / 4
  assert.equal(await a.text("fAvgE"), "7:20 h");    // 12–16, 10–20, 12–20 Uhr: (4 + 10 + 8) / 3
});

pruefe("Wasserfasten: starten, Gewicht, beenden", { ls: { "atem.fastSub": "water" } }, async a => {
  await fasten(a);
  await a.id("fWGoal").getByText("36 h").tap();
  await a.tipp("fAltW"); await a.id("fEdStart").fill(tag(3) + "T18:00"); await a.tipp("fEdOk");
  assert.match(await a.s.locator("#fRingW .lb").innerText(), /^Tag 3/);
  for (const kg of ["80,4", "78"]) { await a.tipp("fAltW"); await a.id("fEdKg").fill(kg); await a.tipp("fEdOk"); }
  assert.match(await a.text("fInfoW"), /80,4 → 78 kg \(−2,4\)/);
  await a.tipp("fGoW"); await a.id("fEdEnd").fill(HEUTE + "T09:00"); await a.tipp("fEdOk"); await a.antwort("Fertig");
  const f = (await a.tagDaten()).fast[0];
  assert.equal(f.kind, "water"); assert.equal(f.goal, 36); assert.equal(f.w.length, 2);
  // 17.1. 18 Uhr bis 20.1. 9 Uhr = 63 h: 18., 19. und 20. zählen
  assert.equal(await a.text("fWN"), "3/3"); assert.equal(await a.text("fWMaxSub"), "2 Tage 15 h");
});

pruefe("Laufendes Intervallfasten als Wasserfasten fortführen", { ls: { "atem.fastActive": { kind: "if", start: JETZT - 20 * STD, goal: 16 } } }, async a => {
  await fasten(a, true);
  await a.tipp("fGoW");
  const f = await a.lies("atem.fastActive");
  assert.equal(f.kind, "water"); assert.equal(f.start, JETZT - 20 * STD); assert.equal(f.goal, 72);
});
