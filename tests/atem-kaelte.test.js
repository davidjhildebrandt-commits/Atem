"use strict";
const { pruefe, assert, HEUTE, JETZT, tag, ms, atem } = require("./hilfe.js");

const kurz = { "atem.settings": { rounds: 3, breaths: 30, tempo: 2.6, recover: 10, sound: 0, pan: 0 } };
/* zweimal tippen; die Uhr steht dabei, damit der Abstand auch auf einem langsamen Rechner kurz genug ist */
const doppelt = async a => {
  const b = await a.id("stage").boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await a.s.clock.pauseAt(await a.s.evaluate(() => Date.now()) + 200);
  await a.s.touchscreen.tap(x, y); await a.s.touchscreen.tap(x, y);
  await a.s.clock.resume();
};
const phase = async (a, t) => { await a.s.waitForFunction(t => document.getElementById("phaseTitle").textContent.startsWith(t), t); };
const nah = (ist, soll) => assert.ok(ist >= soll && ist <= soll + 3, ist + " statt etwa " + soll);

pruefe("Atem: ganze Übung, Fertig, gespeichert", { ls: kurz }, async a => {
  await a.reiter("Atem");
  await a.tipp("startBtn");
  const halten = [40, 65, 90];
  for (const h of halten) {
    await phase(a, "Atme 30 Mal");
    await a.s.clock.fastForward(30 * 2600 + 300);
    await phase(a, "Ausatmen");
    await a.s.clock.fastForward(h * 1000);
    await doppelt(a);
    await phase(a, "Tief einatmen");
    await a.s.clock.fastForward(16600);
  }
  await a.id("sumM").waitFor({ state: "visible" });
  assert.equal(await a.text("sumTitle"), "Gut gemacht");
  await a.tipp("sumOk");
  await a.id("sumM").waitFor({ state: "hidden" });
  assert.ok(await a.id("tab-atem").isVisible()); assert.ok(await a.id("tabbar").isVisible());
  const S = (await a.tagDaten()).sessions;
  assert.equal(S.length, 1); assert.equal(S[0].rounds.length, 3);
  S[0].rounds.forEach((r, i) => nah(r, halten[i]));
  assert.equal(await a.text("atStreak"), "1");
});

pruefe("Atem: abbrechen", { ls: kurz }, async a => {
  await a.reiter("Atem");
  await a.tipp("startBtn"); await phase(a, "Atme 30 Mal");
  await a.tipp("finBtn"); await a.tipp("noBtn");
  assert.ok(await a.id("session").isVisible(), "Nein: Übung läuft weiter");
  await a.tipp("finBtn"); await a.tipp("yesBtn");
  assert.ok(await a.id("tab-atem").isVisible());
  assert.equal(await a.tagDaten(), undefined, "ohne Runde kein Eintrag");
  // in der ersten Retention beendet: die Runde zählt
  await a.tipp("startBtn"); await phase(a, "Atme 30 Mal");
  await doppelt(a); await phase(a, "Ausatmen");
  await a.s.clock.fastForward(30000);
  await a.tipp("finBtn"); await a.tipp("yesBtn");
  assert.equal(await a.text("sumTitle"), "Übung beendet");
  await a.tipp("sumOk");
  nah((await a.tagDaten()).sessions[0].rounds[0], 30);
});

pruefe("Atem: der Tipp auf Fertig löst nichts darunter aus", { ls: kurz }, async a => {
  await a.reiter("Atem"); await a.tipp("startBtn"); await phase(a, "Atme 30 Mal");
  await doppelt(a); await phase(a, "Ausatmen"); await a.s.clock.fastForward(30000);
  await a.tipp("finBtn"); await a.tipp("yesBtn"); await a.id("sumM").waitFor();
  await a.s.evaluate(() => window.addEventListener("click", e => { window.klickZiel = e.target.id || e.target.tagName; }, true));
  await a.tipp("sumOk"); await a.id("sumM").waitFor({ state: "hidden" });
  assert.equal(await a.s.evaluate(() => window.klickZiel), "sumOk");
});

pruefe("Atem: Kennzahlen, nachtragen, ändern, löschen", { ls: { "atem.days": { [tag(2)]: { sessions: [atem(tag(2), [30])] }, [tag(1)]: { sessions: [atem(tag(1), [60, 90])] }, [HEUTE]: { sessions: [atem(HEUTE, [80, 100, 120])] } } } }, async a => {
  await a.reiter("Atem");
  assert.equal(await a.text("atStreak"), "3"); assert.equal(await a.text("atBestStreak"), "Rekord 3 Tage");
  assert.equal(await a.text("atMax"), "2:00"); assert.equal(await a.text("atAvg"), "1:40");
  assert.equal(await a.text("atTrend"), "▲ +0:25 ggü. gestern");
  await a.klapp("atlist");
  await a.tipp("atManual");
  await a.id("edBody").locator("input[type=datetime-local]").fill(tag(4) + "T07:30");
  await a.id("edBody").getByText("+ Runde").tap();
  await a.id("edBody").getByLabel("Minuten").fill("1"); await a.id("edBody").getByLabel("Sekunden").fill("15");
  await a.tipp("edSave");
  const n = (await a.tagDaten(tag(4))).sessions[0];
  assert.deepEqual(n.rounds, [75]); assert.equal(n.t, ms(tag(4), "07:30"));
  // auf den fehlenden Tag verschieben: aus 3 Tagen in Folge werden 4
  await a.id("atList").locator(".sess", { hasText: "R1 01:15" }).getByText("Bearbeiten").tap();
  await a.id("edBody").locator("input[type=datetime-local]").fill(tag(3) + "T07:30");
  await a.tipp("edSave");
  assert.equal(await a.tagDaten(tag(4)), undefined);
  assert.equal(await a.text("atStreak"), "4");
  await a.id("atList").locator(".sess", { hasText: "R1 01:15" }).getByText("Löschen").tap(); await a.antwort("Löschen");
  assert.equal(await a.text("atStreak"), "3");
  // Zukunft wird abgelehnt
  await a.tipp("atManual");
  await a.id("edBody").locator("input[type=datetime-local]").fill("2027-01-21T07:30");
  await a.tipp("edSave");
  assert.equal(await a.text("edErr"), "Der Zeitpunkt liegt in der Zukunft.");
});

pruefe("Kälte: Stoppuhr, nachtragen, Kennzahlen", async a => {
  await a.reiter("Kälte");
  await a.id("cdType").getByText("Eisbad").tap();
  await a.tipp("cdStart");
  assert.equal(await a.text("cdStart"), "Stopp");
  await a.s.clock.fastForward(125000);
  await a.neuLaden();   // läuft nach dem Schließen der App weiter
  await a.reiter("Kälte");
  await a.tipp("cdStart");
  assert.match(await a.text("cVal"), /^2:0[5-9]$/);
  await a.tipp("cPlus"); await a.tipp("ctMinus");
  await a.tipp("cSave");
  const c = (await a.tagDaten()).cold[0];
  assert.equal(c.type, "Eisbad"); assert.equal(c.temp, 4); assert.ok(c.sec >= 135 && c.sec <= 139);
  assert.equal(await a.text("cdTime"), "00:00");

  await a.tipp("cdManual");
  await a.id("cWhen").fill(tag(1) + "T19:00");
  await a.id("cType").getByText("Kalte Dusche").tap();
  await a.s.locator('[data-cd="60"]').tap();
  await a.tipp("cSave");
  const g = (await a.tagDaten(tag(1))).cold[0];
  assert.equal(g.type, "Dusche"); assert.equal(g.sec, 180); assert.ok(!("temp" in g));
  assert.equal(await a.text("kStreak"), "2");
  const [m, s] = (await a.text("kWeek")).split(":").map(Number);
  assert.equal(m * 60 + s, c.sec + 180);
  assert.equal(await a.text("kN"), "an 2 von 30 Tagen");
});

pruefe("Atem und Kälte sind eigene Reiter, alle Namen passen auch auf das kleinste iPhone", async a => {
  await a.reiter("Atem"); assert.equal(await a.s.locator(".screen.on h1").innerText(), "Atem"); assert.equal(await a.s.locator(".screen.on .navSeg").count(), 0);
  await a.reiter("Kälte"); assert.equal(await a.s.locator(".screen.on h1").innerText(), "Kälte");
  for (const width of [320, 375, 393]) {
    await a.s.setViewportSize({ width, height: 700 });
    const r = await a.s.locator("#tabbar button").evaluateAll(L => L.map(b => { const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let q; while ((q = w.nextNode()) && !q.data.trim()); const g = document.createRange(); g.selectNodeContents(q); const t = g.getBoundingClientRect(), x = b.getBoundingClientRect(); return { n: b.innerText.trim(), l: t.left - x.left, r: x.right - t.right }; }));
    assert.deepEqual(r.map(x => x.n), ["Check-in", "Atem", "Kälte", "Ernährung", "Training", "Profil"]);
    for (const x of r) assert.ok(x.l >= -1 && x.r >= -1, width + " px: " + JSON.stringify(x));
  }
});
