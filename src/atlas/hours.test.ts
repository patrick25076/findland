// Run: pnpm dlx tsx --test src/atlas/hours.test.ts
// The hours texts are real: from our OpenStreetMap file of 3 December 2026 and from the Wikivoyage guide.
import assert from "node:assert/strict";
import { test } from "node:test";
import kept from "../../data/atlas/rovaniemi.wikivoyage.json";
import { firstOpen, hoursOn, osmHours, placeHours, spansText } from "@/atlas/hours";

type Place = { name: string; kind: string; hours?: string; lat?: number; lng?: number };
const listed = (name: string) => (kept as unknown as { listings: Place[] }).listings.find((l) => l.name === name)!;

const SAT = "2026-12-05";
const SUN = "2026-12-06";
const MON = "2026-12-07";
const says = (text: string, date: string) => {
  const h = hoursOn(text, date);
  return h === null ? null : h.state === "open" ? spansText(h.spans) : h.state === "closed" ? "closed" : h.state;
};

test("hours: OpenStreetMap opening_hours, with day lists, two spans, months and past midnight", () => {
  assert.equal(says("Mo-Th 10:30-22:00, Fr,Sa 11:00-24:00, Su 11:00-22:00", SAT), "11:00 to 00:00");
  assert.equal(says("Mo-Fr 07:00-10:00, 17:00-21:30; Sa-Su 08:00-11:00, 17:00-21:30", SUN), "08:00 to 11:00 and 17:00 to 21:30");
  assert.equal(says("Tu-Su 10:00-18:00", MON), "closed");
  assert.equal(says("Nov-Mar: Mo-Fr 11:00-22:00; Nov-Mar: Sa-Su 12:00-22:00; Apr-Sep: Mo-Th 11:09-21:09", SAT), "12:00 to 22:00");
  assert.equal(says("Jun-Aug", SAT), "closed");
  assert.equal(says("24/7", SUN), "all day");
  assert.equal(says("Mo-Th 11:00-23:00; Fr 11:00-02:00; Sa 12:00-02:00", SAT), "12:00 to 02:00");
});

test("hours: the guide's words, with closed days, meals and seasons", () => {
  assert.equal(says("Mon–Fri 10:30–14:00 (16:00), Sat Sun closed", SUN), "closed");
  assert.equal(says("Mon–Thu Sun 15:00–22:00, Fri Sat 15:00–23:00; breakfast daily 08:00–11:00; lunch buffet Mon–Fri 11:00–14:00", MON), "08:00 to 14:00 and 15:00 to 22:00");
  assert.equal(says("Mon closed, Tue–Thu 16:00–22:00, Fri 16:00–23:00, Sat 14:00–23:00, Sun 13:00–22:00", MON), "closed");
  assert.equal(says("Mon–Tu 14:00–22:00, W-F 11:00–22:00, Sat 12:00–22:00, Sun 12:00–21:00; lunch buffet", MON), "14:00 to 22:00");
  assert.equal(says("Mon–Fri 10:30–18, Sat 11:00–18:00, Sun closed", SAT), "11:00 to 18:00");
  assert.equal(says("Only in summer", SAT), "closed");
  assert.equal(says("Tue-Sun", MON), "closed");
  assert.equal(says("All year", SAT), "open, times not stated");
});

test("hours: text we cannot read gives no answer, never a guess", () => {
  assert.equal(hoursOn("10:00–17:00 daily in summer, Tue–Sun in winter", SAT), null);
  assert.equal(hoursOn("week 11-12: Sa 10:00-16:00", SAT), null);
  assert.equal(hoursOn('"Bookings only from website"', SAT), null);
  assert.equal(hoursOn(undefined, SAT), null);
  assert.equal(hoursOn("Call ahead", SAT), null);
});

test("hours: the first time a place stays open long enough", () => {
  const h = hoursOn("Mo-Su 18:00-22:30", SAT)!;
  assert.equal(firstOpen(h, 17 * 60 + 30, 20 * 60 + 30, 75), 18 * 60);
  assert.equal(firstOpen(h, 12 * 60, 13 * 60 + 30, 60), null);
  assert.equal(firstOpen(hoursOn("Mo-Fr 10:30-14:00", MON)!, 12 * 60, 13 * 60 + 30, 60), 12 * 60);
  assert.equal(firstOpen(hoursOn("Mo-Fr 10:30-12:30", MON)!, 12 * 60, 13 * 60 + 30, 60), null);
});

test("hours: the same place in OpenStreetMap is found by kind, name and distance, and two sources are combined with care", () => {
  const guide = { source: "Wikivoyage", sourceUrl: "https://en.wikivoyage.org/wiki/Rovaniemi" };
  assert.equal(osmHours("Arktikum Science Centre", listed("Arktikum Science Centre"))?.text, "Tu-Su 10:00-18:00");
  assert.equal(osmHours("Restaurant Pohjanhovi", listed("Restaurant Pohjanhovi")), null, "the hotel's 24/7 is not the restaurant's hours");
  assert.equal(osmHours("Korundi House of Culture", listed("Korundi House of Culture")), null, "the café inside is not the museum");
  assert.equal(osmHours("Arktikum Science Centre", { kind: "see" }), null, "no place on the map, no match");
  const gaissa = placeHours(listed("Lappish Restaurant Gaissa"), SAT, guide);
  assert.equal(gaissa.sources.length, 2);
  assert.equal(gaissa.disagree, true);
  assert.equal(gaissa.hours?.state === "open" && spansText(gaissa.hours.spans), "08:00 to 11:00 and 17:00 to 21:30", "only the hours both sources give");
  const none = placeHours({ name: "A place nobody lists", kind: "eat" }, SAT, guide);
  assert.deepEqual([none.hours, none.sources.length], [null, 0]);
});
