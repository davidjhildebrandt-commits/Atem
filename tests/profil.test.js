"use strict";
const { pruefe, assert, HEUTE, tag, ms, ci, atem } = require("./hilfe.js");

const zusammen = (...L) => { const d = {}; L.forEach(x => Object.entries(x).forEach(([k, v]) => { const t = d[k] = d[k] || {}; Object.entries(v).forEach(([l, w]) => { t[l] = Array.isArray(w) ? (t[l] || []).concat(w) : w; }); })); return d; };
const an = (ns, fn) => Object.fromEntries(ns.map(n => [tag(n), fn(tag(n), n)]));
const reihe = (von, bis, schritt = 1) => { const o = []; for (let n = von; n <= bis; n += schritt) o.push(n); return o; };
const nurDrei = { infrarot: false, lesen: false, journal: false, nem: false, fasten: false, training: false };
const balken = async (a, n) => { const r = a.s.locator("#ovCons .cons").filter({ has: a.s.locator("span", { hasText: new RegExp("^" + n + "$") }) }); return [await r.locator(".pc").innerText(), await r.getAttribute("title")]; };

/* Januar bis heute = 20 Tage: Check-in an 10 (mit heute), Atem an 15 (mit heute), Kälte an 6 Tagen bei Ziel 3× pro Woche */
pruefe("Konsistenz: Anteile, Ziele, Durchschnitt, Monate", { ls: { "atem.features": nurDrei, "atem.goals": { kalt: 3 }, "atem.days": zusammen(
  an(reihe(0, 9), () => ({ checkin: ci() })), an(reihe(0, 14), k => ({ sessions: [atem(k)] })),
  an([1, 2, 3, 8, 9, 16], k => ({ cold: [{ id: "k" + k, t: ms(k), sec: 60, type: "Dusche" }] })), an([20, 21], k => ({ sessions: [atem(k)] }))) } }, async a => {
  await a.reiter("Profil");
  assert.equal(await a.text("ovMon"), "Januar 2027");
  assert.deepEqual(await balken(a, "Check-in"), ["10/20", "50 %"]);
  assert.deepEqual(await balken(a, "Atemübung"), ["15/20", "75 %"]);
  assert.deepEqual(await balken(a, "Kälte"), ["6/9", "67 %"]);      // 3 × 20 / 7 = 8,6 → 9
  assert.equal(await a.text("ovScore"), "Habits 64 %");              // (50 + 75 + 67) / 3
  await a.tipp("ovPrev");
  assert.equal(await a.text("ovMon"), "Dezember 2026");
  assert.deepEqual(await balken(a, "Atemübung"), ["2/2", "100 %"]);     // erst ab dem ersten Eintrag
  assert.ok(await a.id("ovPrev").isDisabled(), "davor gibt es keine Einträge");
});

/* heute noch offen: der Tag zählt erst, wenn er erledigt ist */
const serien = { ls: { "atem.goals": { kalt: 2 }, "atem.days": zusammen(
  an([1, 2, 3, 5, 6, 7, 8], k => ({ sessions: [atem(k)] })),
  // Wochen ab 11.1. und 4.1. je 2 Tage, ab 28.12. nur 1 Tag
  an([4, 8, 11, 16, 22], k => ({ cold: [{ id: "k" + k, t: ms(k), sec: 60, type: "Dusche" }] }))) } };
pruefe("Serien: heute offen, Lücke, Wochenziel", serien, async a => {
  const serie = n => a.s.locator("#todayList .hrow", { hasText: n }).locator(".st").innerText().then(t => t.replace(/\s+/g, " ").trim());
  assert.equal(await serie("Atemübung"), "3 Tage"); assert.equal(await serie("Kälte"), "2 Wochen");
  await a.reiter("Atem");
  assert.equal(await a.text("atBestStreak"), "Rekord 4 Tage");
  await a.unter("Kälte");
  assert.equal(await a.text("kStreak"), "2");
});

pruefe("Kälte mit Wochenziel: Rekord und Beschriftung", serien, async a => {
  await a.reiter("Atem"); await a.unter("Kälte");
  assert.equal(await a.text("kBestStreak"), "Rekord 2 Wochen", "nur Wochen, in denen das Ziel erreicht war");
  assert.match(await a.id("kStreak").locator("..").innerText(), /Wochen in Folge/, "die Zahl sind Wochen, nicht Tage");
});

/* 24 Tage: Atem jeden zweiten Tag, Energie danach 8, sonst 4 (steht im Check-in des Folgetags) */
pruefe("Was dir gut tut: Mittelwerte mit und ohne", { ls: { "atem.days": zusammen(an(reihe(2, 24, 2), k => ({ sessions: [atem(k)] })), an(reihe(0, 23), (k, n) => ({ checkin: ci({ energy: n % 2 ? 8 : 4, mood: 5 }) }))) } }, async a => {
  await a.reiter("Profil");
  const r = a.s.locator("#ovEffect .mxR", { hasText: "Atemübung" });
  assert.equal(await r.locator(".v").innerText(), "+5");
  await r.tap();
  assert.match(await a.s.locator("#ovEffect .mxDet").innerText(), /Ø 8 an 12 Tagen mit, 4 an 12 Tagen ohne\. Bewertung \+5\./);
  await a.id("ovEffect").getByText("Stimmung", { exact: true }).tap();
  assert.equal(await r.locator(".v").innerText(), "0");
});

/* Energie gestern = 8 aus dem Check-in von heute; vorgestern fehlt der Check-in, dort zählt Ø (3 + 6) / 2 = 4,5 */
pruefe("Habits und Befinden: Woche, Monat, Kurz-Check-ins", { ls: { "atem.days": { [HEUTE]: { checkin: ci({ energy: 8 }) }, [tag(2)]: { quick: [{ id: "a", t: ms(tag(2), "09:00"), energy: 3 }, { id: "b", t: ms(tag(2), "18:00"), energy: 6 }], sessions: [atem(tag(2))] }, [tag(20)]: { checkin: ci({ energy: 1 }) } } } }, async a => {
  await a.reiter("Profil");
  const chip = () => a.s.locator("#cbChips button", { hasText: "Energie" }).locator("b").innerText();
  assert.equal(await chip(), "6,3");                                  // (8 + 4,5) / 2
  await a.id("cbSeg").getByText("Monat").tap();
  assert.equal(await chip(), "4,5");                                  // (8 + 4,5 + 1) / 3
  await a.id("cbSeg").getByText("Woche").tap();
  await a.s.locator('#cbBox [data-h="atem"]').tap();
  assert.equal(await a.text("tip"), "Atemübung an 1 von 7 Tagen Ø mit ohne Energie 4,5 8");
});

pruefe("Gesundheit: Krankheitstage und Beschwerde", { ls: { "atem.days": an([3, 4, 5, 40, 41], () => ({ checkin: ci({ sick: 1, sickNote: "Erkältung" }) })) } }, async a => {
  await a.reiter("Profil");
  assert.deepEqual([await a.text("imm30"), await a.text("imm365"), await a.text("immSince")], ["3", "5", "3"]);
  assert.equal(await a.s.locator("#immList .sess").count(), 2);
  await a.tipp("ailAdd"); await a.id("ailBody").getByLabel("Name").fill("Knie"); await a.tipp("ailOk");
  await a.reiter("Check-in");
  await a.id("ciForm").getByLabel("Knie 4 von 10").tap();
  for (const n of ["Schlafqualität", "Aufstehen", "Energie", "Stimmung"]) await a.id("ciForm").getByLabel(n + " 5 von 10").tap();
  await a.tipp("ciSave"); await a.reiter("Profil");
  assert.match(await a.text("ailList"), /Knie seit 20\. Jan\., Tag 1.*Zuletzt 4 von 10/);
});
