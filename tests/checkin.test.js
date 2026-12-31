"use strict";
const { pruefe, assert, HEUTE, tag, ms, ci } = require("./hilfe.js");

const werte = async (a, w) => { for (const [n, v] of Object.entries(w)) await a.s.locator("#ciForm").getByLabel(n + " " + v + " von 10", { exact: true }).tap(); };
const frage = (a, t) => a.s.locator("#ciForm .q", { hasText: t });
const heuteZeile = (a, n) => a.s.locator("#todayList .hrow").filter({ has: a.s.locator(".nm", { hasText: new RegExp("^" + n) }) });

pruefe("Check-in: alle Fragen beantworten, speichern, bearbeiten", async a => {
  assert.equal(await a.text("ciHello"), "Guten Morgen");
  assert.ok(await a.id("ciSave").isDisabled(), "ohne Bewertungen nicht speicherbar");
  await werte(a, { "Schlafqualität": 7, "Aufstehen": 4, "Energie": 8 });
  assert.ok(await a.id("ciSave").isDisabled(), "eine Bewertung fehlt noch");
  await werte(a, { "Stimmung": 9 });
  // Ja/Nein steht auf Nein; Arbeit = Ja fragt zusätzlich nach der Belastung
  assert.equal(await a.s.locator("#ciForm .yn button.on", { hasText: "Ja" }).count(), 0);
  await frage(a, "Alkohol").getByText("Ja", { exact: true }).tap();
  await frage(a, "gearbeitet").getByText("Ja", { exact: true }).tap();
  assert.ok(await a.id("ciSave").isDisabled(), "Belastung fehlt noch");
  await werte(a, { "Belastung körperlich": 3, "Belastung psychisch": 6 });
  await frage(a, "gerade krank").getByText("Ja", { exact: true }).tap();
  await a.id("ciSick").fill("Erkältung");
  await a.s.getByLabel("Eingeschlafen 10 Minuten später").tap();
  await a.tipp("ciSave");

  const c = (await a.tagDaten()).checkin;
  for (const [k, v] of Object.entries({ sleep: 7, wake: 4, energy: 8, mood: 9, alc: 1, work: 1, workB: 3, workM: 6, weed: 0, smoke: 0, caf: 0, screen: 0, noout: 0, sick: 1, sickNote: "Erkältung", bed: 1390, up: 420 })) assert.equal(c[k], v, k);
  // eingeklappt: die Heute-Liste ist ohne Scrollen zu sehen
  assert.ok(!(await a.id("ciValues").isVisible()), "Check-in ist nach dem Speichern eingeklappt");
  assert.ok((await a.s.locator("#todayList .hrow").nth(3).boundingBox()).y < 620, "Habits stehen im Bild");
  await a.klapp("cidone");
  const t = await a.text("ciValues");
  for (const x of ["23:10–07:00 · 7 h 50 min", "Schlafqualität 7/10", "Belastung psychisch 6/10", "Alkohol", "Krank: Erkältung"]) assert.ok(t.includes(x), x + " fehlt in: " + t);
  assert.ok(!(await a.id("ciBadge").isVisible()));

  await a.tipp("ciEdit");
  await werte(a, { "Energie": 2 });
  await frage(a, "gearbeitet").getByText("Nein", { exact: true }).tap();
  await a.tipp("ciSave");
  assert.ok(!(await a.id("ciValues").isVisible()), "nach dem Ändern wieder eingeklappt");
  const d = (await a.tagDaten()).checkin;
  assert.equal(d.energy, 2); assert.equal(d.mood, 9); assert.equal(d.work, 0); assert.ok(!("workB" in d));
  // nach dem Neuladen noch da
  await a.neuLaden(); await a.klapp("cidone");
  assert.ok((await a.text("ciValues")).includes("Energie 2/10"));
});

pruefe("Kurz-Check-in: eintragen, ändern, löschen", async a => {
  await a.klapp("quick");
  await a.tipp("qkAdd");
  assert.ok(await a.id("qkSave").isDisabled());
  await a.id("quickM").getByLabel("Energie 3 von 10").tap();
  await a.tipp("qkSave");
  assert.equal(await a.text("qkSub"), "heute 1×");
  await a.id("qkList").getByText("Bearbeiten").tap();
  await a.id("quickM").getByLabel("Stimmung 8 von 10").tap();
  await a.tipp("qkSave");
  const q = (await a.tagDaten()).quick;
  assert.equal(q.length, 1); assert.equal(q[0].energy, 3); assert.equal(q[0].mood, 8);
  await a.id("qkList").getByText("Löschen").tap(); await a.antwort("Löschen");
  assert.equal(await a.tagDaten(), undefined);
});

pruefe("Heute-Liste und Wochenansicht: abhaken und abwählen", { ls: { "atem.days": { [tag(1)]: { sessions: [{ id: "x", t: ms(tag(1), "08:00"), rounds: [60, 95] }] } } } }, async a => {
  await heuteZeile(a, "Lesen").tap();
  assert.deepEqual((await a.tagDaten()).small.map(x => x.h), ["lesen"]);
  assert.equal(await a.text("todayCount"), "1 von 6 erledigt");
  await heuteZeile(a, "Lesen").tap();
  assert.equal(await a.tagDaten(), undefined);

  await a.id("ciView").getByText("Woche", { exact: true }).tap();
  // Mittwoch: Do bis So liegen in der Zukunft
  assert.equal(await a.s.locator("#wkGrid .wkD button:disabled").count(), 4);
  await a.s.locator("#wkGrid .wkD button").nth(1).tap();
  const atemFeld = a.s.locator("#wkGrid .wkH button", { hasText: "Atem" });
  await atemFeld.tap();
  assert.equal(await a.tagDaten(tag(1)), undefined, "abgewählt");
  await atemFeld.tap();
  assert.deepEqual((await a.tagDaten(tag(1))).sessions[0].rounds, [60, 95], "Zeiten sind nach erneutem Antippen wieder da");
  await a.tipp("wkPrev");
  assert.ok((await a.text("wkLabel")).startsWith("Letzte Woche"));
  await a.s.locator("#wkGrid .wkH button", { hasText: "Kälte" }).tap();
  assert.equal((await a.tagDaten(tag(3))).cold.length, 1, "Sonntag der letzten Woche");
});

pruefe("Check-in nachtragen und ändern über die Woche", { ls: { "atem.days": { [HEUTE]: { checkin: ci() } }, "atem.ciView": "week" } }, async a => {
  await a.s.locator("#wkGrid .wkD button").nth(0).tap();
  await a.tipp("wkDay");
  await a.id("dayBody").getByText("Nachtragen", { exact: true }).tap();
  assert.equal(await a.text("ciFormTitle"), "Check-in nachtragen");
  await werte(a, { "Schlafqualität": 5, "Aufstehen": 5, "Energie": 5, "Stimmung": 5 });
  await a.tipp("ciSave");
  assert.equal((await a.tagDaten(tag(2))).checkin.energy, 5);
  await a.tipp("wkDay");
  await a.id("dayBody").getByText("Bearbeiten").first().tap();
  await werte(a, { "Energie": 1 });
  await a.tipp("ciSave");
  assert.equal((await a.tagDaten(tag(2))).checkin.energy, 1);
  assert.equal((await a.tagDaten(HEUTE)).checkin.energy, 6, "heute bleibt unverändert");
});

pruefe("Check-in: Fragen abschalten und eigene Frage", async a => {
  await a.tipp("ciSetBtn");
  await a.id("ciQList").locator(".featRow", { hasText: "Aufstehen" }).tap();
  await a.id("ciQList").getByText("+ Eigene Frage").tap();
  await a.id("cuBody").locator("input").first().fill("Kopfschmerzen");
  await a.tipp("cuOk"); await a.tipp("ciSetOk");
  assert.equal(await frage(a, "Aufstehen").count(), 0);
  await werte(a, { "Schlafqualität": 5, "Energie": 5, "Stimmung": 5, "Kopfschmerzen": 2 });
  await a.tipp("ciSave");
  const c = (await a.tagDaten()).checkin, k = (await a.lies("atem.custom")).marks[0].k;
  assert.equal(c[k], 2); assert.equal(c.wake, undefined);
});

pruefe("Schlafrad: daneben scrollen verstellt nichts, Ziehen am Griff und am Bogen schon", { nurChromium: true }, async a => {
  const rad = a.s.locator("#ciForm .slpDial"), zeit = () => a.s.locator("#ciForm .slpCol b").allInnerTexts();
  const cdp = await a.ctx.newCDPSession(a.s), oben = async () => (await rad.boundingBox()).y;
  // Punkt auf dem Rad: Uhrzeit in Stunden, Abstand zur Mitte in Einheiten der Zeichnung (Ring = 112)
  const punkt = async (h, r) => { const b = await rad.boundingBox(), w = h / 12 * Math.PI, f = b.width / 264; return [b.x + b.width / 2 + Math.sin(w) * r * f, b.y + b.height / 2 - Math.cos(w) * r * f]; };
  const wisch = async (von, nach) => {
    const t = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
    await t("touchStart", von);
    for (let i = 1; i <= 12; i++) await t("touchMove", [von[0] + (nach[0] - von[0]) * i / 12, von[1] + (nach[1] - von[1]) * i / 12]);
    await t("touchEnd");
  };
  const mitte = () => rad.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await mitte();
  assert.deepEqual(await zeit(), ["23:00", "07:00"]);

  // rechts neben dem Ring und in der Mitte: die Seite scrollt, die Zeiten bleiben
  for (const p of [[6, 142], [6, 20]]) {
    await mitte(); const y = await oben(), v = await punkt(...p);
    await wisch(v, [v[0], v[1] - 120]);
    await a.s.waitForTimeout(300);
    assert.ok(await oben() < y - 40, "Seite scrollt nicht");
    assert.deepEqual(await zeit(), ["23:00", "07:00"]);
  }
  // Antippen und leichtes Wackeln auf Griff und Bogen verstellt nichts, auch neben der Griffmitte
  await mitte();
  for (const p of [[7.6, 112], [3, 112]]) { const v = await punkt(...p); await wisch(v, [v[0], v[1] + 5]); }
  assert.deepEqual(await zeit(), ["23:00", "07:00"]);

  // Ziehen: die Seite steht still
  const y = await oben();
  await wisch(await punkt(7, 112), await punkt(9, 112));
  const [b1, u1] = await zeit();
  assert.equal(b1, "23:00"); assert.ok(u1 >= "08:00" && u1 <= "09:10", u1);
  await wisch(await punkt(3, 112), await punkt(4.5, 112));
  const [b2, u2] = await zeit();
  assert.ok(b2 >= "00:00" && b2 < "01:00", b2); assert.ok(u2 > u1, u2);
  assert.equal(await oben(), y);
});
