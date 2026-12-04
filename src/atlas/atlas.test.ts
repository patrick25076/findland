// Run: pnpm dlx tsx --test src/atlas/atlas.test.ts
// The fixtures are real answers of each source, recorded on 4 December 2026. No network is used.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { feelsLike, parseForecast, wearLine } from "@/atlas/conditions";
import { getThere, pickFlights } from "@/atlas/get-there";
import { parseTrains, stationFor } from "@/atlas/ground";
import { KiwiStop, type KiwiAnswer } from "@/atlas/kiwi";
import { catalogue, pick, planWeekend, shortlist, travelEstimate, tripDays } from "@/atlas/plan";
import { daylight } from "@/atlas/sun";
import { parseListings } from "@/atlas/wikivoyage";
import type { Availability } from "@/contracts/availability";

process.env.ATLAS_FAKE = "1";
const fx = (name: string) => JSON.parse(readFileSync(path.join(process.cwd(), "src", "atlas", "fixtures", name), "utf8"));
const NOW = Date.parse("2026-12-04T08:00:00Z");
const kiwi: KiwiAnswer = { itineraries: fx("kiwi-hel-rvn.json").itineraries, readAt: "2026-12-04T08:00:00.000Z" };

test("trains: seven direct trains from Helsinki, the late ones are night trains", () => {
  const rides = parseTrains(fx("trains-hki-roi.json"), "HKI", "ROI");
  assert.equal(rides.length, 7);
  assert.deepEqual(rides[1], { train: "IC 23", kind: "day train", departs: "2026-12-11 08:20", arrives: "2026-12-11 16:46", durationMinutes: 506, changes: 0, cancelled: false });
  assert.equal(rides.filter((r) => r.kind === "night train").length, 3);
  assert.deepEqual(stationFor("London"), { code: "HKI", name: "Helsinki", assumed: true });
  assert.equal(stationFor("Tampere").code, "TPE");
});

test("flights: the cheapest first, price per person from the total", () => {
  const picks = pickFlights(kiwi, 2);
  assert.equal(picks[0].label, "cheapest");
  assert.equal(picks[0].priceTotalEur, 336);
  assert.equal(picks[0].pricePerPersonEur, 168);
  assert.equal(picks[0].out.changes, 0);
  assert.match(picks[0].bookingUrl, /^https:\/\/kiwi\.com\//);
});

test("get_there: a stopped flight search says not checked and still gives trains and the bus", async () => {
  const out = await getThere(
    { from: "Helsinki", date: "2026-12-11", people: 2 },
    { now: () => NOW, search: async () => Promise.reject(new KiwiStop("cap", "The flight search has used its 300 searches for today, so no new price was fetched.")) },
  );
  assert.ok(!("error" in out));
  assert.equal(out.flights.status, "not_checked");
  assert.match(out.flights.note, /300 searches/);
  assert.equal(out.trains.there.rides.length, 7);
  assert.equal(out.airportBus.priceAdultEur, 8);
  assert.match(out.trains.there.price, /^not checked/);
});

test("get_there: refuses a past date and a trip that starts in Rovaniemi", async () => {
  assert.ok("error" in (await getThere({ from: "Oulu", date: "2026-12-01" }, { now: () => NOW })));
  assert.ok("error" in (await getThere({ from: "Rovaniemi", date: "2026-12-11" }, { now: () => NOW })));
});

test("weather: hours in Finnish time, wind chill and the clothing line", () => {
  const f = parseForecast(fx("met-rovaniemi.json"));
  assert.equal(f.hours[0].date, "2026-12-04");
  assert.equal(f.hours[0].time, "10:00");
  assert.equal(f.hours[0].tempC, -12);
  assert.equal(feelsLike(-10, 5), -17);
  assert.equal(feelsLike(-10, 0.5), -10);
  assert.match(wearLine(-20, 2), /^Thermal base layer/);
});

test("daylight: early December in Rovaniemi has a bit over three hours of sun", () => {
  const d = daylight({ lat: 66.5, lng: 25.73 }, "2026-12-05");
  assert.equal(d.sunrise, "10:23");
  assert.equal(d.sunset, "13:51");
});

test("guide: a listing keeps its hours, price and level, and a dead link is marked", () => {
  const text = "\n===Budget===\n* {{eat\n| name=Test Cafe | url=https://example.org | lat=66.5 | long=25.7\n| hours=Mon–Fri 10:30–14:00, Sat Sun closed | price=Lunch €15\n| content=Soup and bread.\n}}\n* {{eat\n| name=Gone Grill | url=https://gone.example | content=Burgers.\n}} {{Dead link|date=November 2026 |bot=InternetArchiveBot}}\n";
  const [cafe, gone] = parseListings(text);
  assert.equal(cafe.level, "budget");
  assert.equal(cafe.price, "Lunch €15");
  assert.equal(gone.about, "Burgers.");
  assert.equal(gone.deadLink, true);
});


test("trip days: a late arrival leaves only the night, an early departure leaves nothing", () => {
  const days = tripDays({ date: "2026-12-04", time: "19:00" }, { date: "2026-12-06", time: "17:00" });
  assert.deepEqual(days[0].parts, ["night"]);
  assert.deepEqual(days[1].parts, ["morning", "afternoon", "evening", "night"]);
  assert.deepEqual(days[2].parts, ["morning"]);
});

test("picks: a deposit-like price is left out, low is cheaper than high", () => {
  const all = catalogue("2026-12-04");
  const opts = { winter: true, smallChild: false, photo: false };
  const list = shortlist(all, "aurora", { ...opts, budget: "mid" });
  assert.ok(list.length > 10);
  const middle = list[Math.floor(list.length / 2)].priceEur!;
  assert.ok(list[0].priceEur! >= middle * 0.4);
  assert.ok(list.every((c) => !/private/i.test(c.title)));
  const low = pick(shortlist(all, "husky", { ...opts, budget: "low" }), "low", new Set())!;
  const high = pick(shortlist(all, "husky", { ...opts, budget: "high" }), "high", new Set())!;
  assert.ok(low.chosen.priceEur! < high.chosen.priceEur!);
});

test("plan_weekend: every line has a source, a checked line says free, the rest say not checked", async () => {
  const free: Availability = {
    status: "done", businessId: "x", date: "2026-12-05", people: 2, available: true,
    times: [{ time: "10:00", free: true }, { time: "14:00", free: true }],
    pricePerPerson: 150, total: 300, currency: "EUR", bookingUrl: "https://operator.example/book", sourceUrl: "https://operator.example/book", readAt: "2026-12-04T08:00:00.000Z", note: "Room for 2.",
  };
  let checks = 0;
  const out = await planWeekend(
    { arrival: "2026-12-05T08:00", departure: "2026-12-06T18:00", people: 2, interests: ["husky"], budget: "mid" },
    {
      now: () => NOW,
      check: async (input) => ({ ...free, businessId: input.businessId, date: input.date, people: input.people, ...(checks++ === 0 ? {} : { status: "could_not_read" as const, available: null, times: [] }) }),
      aurora: async () => ({ error: "not used in this test" }),
      conditions: async () => ({ error: "not used in this test" }),
      guide: async () => ({ listings: parseListings("* {{see\n| name=Arktikum Science Centre | hours=Tue–Sun | price=€18 | lat=66.5084 | long=25.7\n| content=Museum.\n}}\n"), readAt: "2026-12-04T08:00:00.000Z", live: false }),
      town: async () => ({ doors: [], centre: null }),
      later: () => {},
    },
  );
  assert.ok(!("error" in out));
  const lines = out.days.flatMap((d) => d.lines);
  const husky = lines.find((l) => l.type === "activity")!;
  assert.equal(husky.availability.status, "free");
  assert.equal(husky.when, "10:00");
  assert.equal(husky.priceTotalEur, 300);
  assert.equal(husky.bookingUrl, "https://operator.example/book");
  assert.ok(lines.length >= 3);
  for (const l of lines) assert.ok(l.source && l.availability.status, `line ${l.what} has a source and a status`);
  assert.equal(out.days[0].weather.line.startsWith("not checked"), true);
  assert.equal(out.cost.activitiesForEverybodyEur.ofThePicksAsShown, 300);
  assert.match(out.notice, /^A plan, not a booking/);
});

test("plan_weekend: refuses a past arrival and a stay over 7 days", async () => {
  assert.ok("error" in (await planWeekend({ arrival: "2026-12-01", departure: "2026-12-03" }, { now: () => NOW })));
  assert.ok("error" in (await planWeekend({ arrival: "2026-12-05", departure: "2026-12-20" }, { now: () => NOW })));
});

test("travel: an estimate from the straight line, and a step too far to walk is flagged for a visitor with no car", async () => {
  assert.deepEqual(travelEstimate(1), { straightLineKm: 1, estimatedKm: 1.4, onFootMinutes: 19, byCarMinutes: 7 });
  assert.deepEqual(travelEstimate(6.8), { straightLineKm: 6.8, estimatedKm: 9.5, onFootMinutes: undefined, byCarMinutes: 21 });
  const deps = {
    now: () => NOW,
    board: async () => null,
    refresh: async () => null,
    check: async () => { throw new Error("not used"); },
    aurora: async () => ({ error: "not used in this test" }),
    conditions: async () => ({ error: "not used in this test" }),
    guide: async () => ({ listings: parseListings("* {{see\n| name=Santa Claus Village | hours=All year | lat=66.5436 | long=25.8473\n| content=Santa.\n}}\n* {{eat\n| name=Roka | hours=Daily 11:00–22:00 | lat=66.5035 | long=25.7300\n| content=Bistro.\n}}\n"), readAt: "2026-12-04T08:00:00.000Z", live: false }),
    town: async () => ({ doors: [], centre: null }),
    later: () => {},
  };
  const stay = { arrival: "2026-12-05T08:00", departure: "2026-12-05T23:00", people: 2, interests: ["santa"], budget: "low" as const };
  const onFoot = await planWeekend(stay, deps);
  assert.ok(!("error" in onFoot));
  const village = onFoot.days[0].lines.find((l) => /Santa Claus Village/.test(l.what))!;
  assert.equal(village.travel!.needsCarOrRide, true);
  assert.match(village.travel!.line, /^From the town centre: about 9\.\d km \(6\.\d km in a straight line\), too far to walk in winter/);
  assert.equal(onFoot.gettingAround.stepsThatNeedACarOrARide.length >= 1, true);
  assert.ok(onFoot.assumed.some((a) => /assumes you have none/.test(a)));
  const byCar = await planWeekend({ ...stay, hasCar: true }, deps);
  assert.ok(!("error" in byCar));
  assert.equal(byCar.days[0].lines.find((l) => /Santa Claus Village/.test(l.what))!.travel!.needsCarOrRide, false);
  assert.deepEqual(byCar.gettingAround.stepsThatNeedACarOrARide, []);
});
