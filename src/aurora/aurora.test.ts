// Run: pnpm dlx tsx --test src/aurora/aurora.test.ts
// The fixtures are the real answers of each feed, recorded on 4 December 2026 at 08:00 UTC.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { moonAltitude, moonLit, sunAltitude } from "@/aurora/astro";
import { findPlace, kpForOverhead, magneticLatitude, thresholdFor } from "@/aurora/facts";
import { buildOutlook, buildSeason } from "@/aurora/outlook";
import { parseFmiCloud, parseKp, parseOutlook, parseOvation, parseRIndex, type AuroraData } from "@/aurora/sources";
import { auroraOutlook } from "@/aurora/tool";
import { plainAuroraTour, tourPlaces, type PlacesDeps } from "@/aurora/places";
import { auroraTours, darkSpots } from "@/aurora/town";
import { allOperators } from "@/availability/operators";
import type { Availability } from "@/contracts/availability";

const fx = (name: string) => readFileSync(path.join(process.cwd(), "src", "aurora", "fixtures", name), "utf8");
const ROI = findPlace("Rovaniemi")!;
const READ = "2026-12-04T08:00:00.000Z";
const NOW = Date.parse("2026-12-04T08:00:00Z");

const recorded = (): AuroraData => ({
  kp: parseKp(JSON.parse(fx("kp-forecast.json")), READ),
  outlook: parseOutlook(fx("outlook27.txt"), READ),
  cloud: parseFmiCloud(fx("fmi-cloud.xml"), "https://opendata.fmi.fi/wfs", READ),
  nowcast: parseOvation(JSON.parse(fx("ovation.json")), ROI, READ),
  magnetic: parseRIndex(JSON.parse(fx("r-index.json")), ROI, READ),
});

test("sun and moon: known values for Rovaniemi", () => {
  // 4 December: the sun barely clears the horizon at noon and is far below it at midnight.
  const noon = sunAltitude(Date.parse("2026-12-04T10:15:00Z"), ROI);
  assert.ok(noon > 0 && noon < 2.5, `noon sun ${noon}`);
  assert.ok(sunAltitude(Date.parse("2026-12-04T22:00:00Z"), ROI) < -40);
  // Midsummer: the sun only touches the horizon.
  assert.ok(sunAltitude(Date.parse("2026-06-21T22:15:00Z"), ROI) > -1);
  // New moon on 9 December 2026, full moon on 24 December 2026.
  assert.ok(moonLit(Date.parse("2026-12-09T01:00:00Z")).fraction < 0.02);
  assert.ok(moonLit(Date.parse("2026-12-24T01:30:00Z")).fraction > 0.98);
  const dec4 = moonLit(Date.parse("2026-12-04T22:00:00Z"));
  assert.ok(dec4.fraction > 0.1 && dec4.fraction < 0.35 && !dec4.waxing, JSON.stringify(dec4));
  assert.ok(Math.abs(moonAltitude(NOW, ROI)) < 60);
});

test("threshold: Rovaniemi needs a far lower Kp than the rule for the south", () => {
  const m = magneticLatitude(66.5);
  assert.ok(m > 62.5 && m < 63.5, `magnetic latitude ${m}`);
  assert.equal(kpForOverhead(63), 1.5);
  assert.equal(kpForOverhead(56.9), 4.6);
  const t = thresholdFor(ROI);
  assert.ok(t.kpForOverhead <= 2);
  assert.ok(t.sources.every((s) => s.url.startsWith("https://") && s.readAt));
});

test("parsers read the recorded answers", () => {
  const d = recorded();
  assert.ok(d.kp!.steps.some((s) => s.predicted) && d.kp!.steps.some((s) => !s.predicted));
  assert.deepEqual(d.outlook!.days.find((x) => x.date === "2026-12-04"), { date: "2026-12-04", kp: 5 });
  assert.equal(d.outlook!.issued, "2026-11-30");
  assert.equal(d.cloud!.hours.length, 120);
  assert.equal(d.nowcast!.overhead, 0);
  assert.deepEqual(d.nowcast!.north, { percent: 4, km: 777 });
  assert.deepEqual(d.magnetic!.stations.map((s) => s.station), ["Ranua", "Pello"]);
  assert.equal(d.magnetic!.stations[0].lower, 70);
});

test("outlook: three nights, each with chance, hours, cloud, darkness and advice", () => {
  const o = buildOutlook(ROI, recorded(), NOW, 3);
  assert.equal(o.nights.length, 3);
  assert.deepEqual(o.nights.map((n) => n.night), ["2026-12-04", "2026-12-05", "2026-12-06"]);
  for (const n of o.nights) {
    assert.ok(n.chanceLine.length > 10 && n.advice.length > 20);
    assert.ok(n.bestHours && /^\d\d:\d\d$/.test(n.bestHours.from));
    assert.ok(n.cloud && n.cloud.sourceUrl && n.cloud.readAt === READ);
    assert.ok(n.darkness.darkHours! >= 14 && n.darkness.darkHours! <= 18, `dark hours ${n.darkness.darkHours}`);
    assert.ok(n.darkness.moon.litPercent >= 0 && n.darkness.moon.litPercent < 40);
    assert.equal(n.rough, false);
    assert.ok(!/—/.test(n.advice));
  }
  assert.equal(o.missing.length, 0);
  assert.equal(o.sources.length, 5);
  assert.equal(o.now.darkNow, false);
});

test("outlook: past the third night it is rough and says so", () => {
  const o = buildOutlook(ROI, recorded(), NOW, 6);
  const far = o.nights[5];
  assert.equal(far.rough, true);
  assert.match(far.roughNote!, /rough outlook/);
  assert.match(far.advice, /^Rough outlook only/);
  assert.equal(far.kpSource!.sourceUrl, "https://services.swpc.noaa.gov/text/27-day-outlook.txt");
});

test("outlook: solid cloud all night says do not pay for a tour", () => {
  const d = recorded();
  d.cloud = { ...d.cloud!, hours: d.cloud!.hours.map((h) => ({ ...h, cloud: 100 })) };
  const n = buildOutlook(ROI, d, NOW, 1).nights[0];
  assert.equal(n.chance, "very low");
  assert.match(n.advice, /Solid cloud over Rovaniemi all night. Do not pay for a tour tonight/);
});

test("outlook: clear sky and Kp over the threshold says go", () => {
  const d = recorded();
  d.cloud = { ...d.cloud!, hours: d.cloud!.hours.map((h) => ({ ...h, cloud: 5 })) };
  const n = buildOutlook(ROI, d, NOW, 1).nights[0];
  assert.ok(n.chance === "good" || n.chance === "very good", n.chance);
  assert.match(n.advice, /^Clear from \d\d:\d\d to \d\d:\d\d and activity is (moderate|high)\. Go north of the city lights\./);
});

test("outlook: any one source down still answers and names it", () => {
  for (const key of ["kp", "outlook", "cloud", "nowcast", "magnetic"] as const) {
    const d = { ...recorded(), [key]: null };
    const o = buildOutlook(ROI, d, NOW, 3);
    assert.equal(o.nights.length, 3);
    assert.equal(o.missing.length, 1, key);
    assert.ok(o.missingLine);
    assert.ok(o.nights[0].advice.length > 20);
  }
  const none = buildOutlook(ROI, { kp: null, outlook: null, cloud: null, nowcast: null, magnetic: null }, NOW, 2);
  assert.equal(none.nights[0].chance, "unknown");
  assert.ok(none.nights[0].darkness.darkHours! > 10);
});

test("outlook: FMI cloud down says cloud cover is unknown tonight and still gives activity and darkness", () => {
  const o = buildOutlook(ROI, { ...recorded(), cloud: null }, NOW, 2);
  const n = o.nights[0];
  assert.deepEqual(o.missing, [{ source: "FMI cloud forecast", effect: "cloud cover is unknown, so the chance counts activity and darkness only" }]);
  assert.match(n.advice, /^Cloud cover is unknown tonight because the FMI forecast did not answer\. Activity is (high|moderate|low) and it is dark from 17:00 to 08:00\./);
  assert.equal(n.cloud, undefined);
  assert.ok(n.numbers!.kp! > 0 && n.darkness.darkHours === 15 && n.bestHours);
  assert.match(n.chanceLine, /cloud cover unknown/);
});

test("outlook: a midsummer night has no chance", () => {
  const n = buildOutlook(ROI, recorded(), Date.parse("2026-06-21T08:00:00Z"), 1).nights[0];
  assert.equal(n.chance, "none");
});

test("season: dark months have aurora nights, summer has none", () => {
  const s = buildSeason(ROI, NOW);
  assert.equal(s.months.length, 12);
  const by = Object.fromEntries(s.months.map((m) => [m.month, m]));
  assert.equal(by.December.darkNights, 31);
  assert.deepEqual(by.December.auroraNightsIfEveryNightWereClear, { from: 8, to: 16 });
  assert.equal(by.June.darkNights, 0);
  assert.equal(by.July.darkNights, 0);
  assert.equal(by.March.fmiBestMonth, true);
  assert.ok(s.sources.every((x) => x.url.includes("ilmatieteenlaitos.fi")));
});

test("tool: unknown place is an error, the default is Rovaniemi", async () => {
  const deps = { load: async () => recorded(), now: () => NOW, places: async () => ({ status: "none" as const, line: "not read in this test" }) };
  const bad = await auroraOutlook({ place: "Lisbon" }, deps);
  assert.ok("error" in bad);
  const ok = await auroraOutlook({}, deps);
  assert.ok(!("error" in ok) && ok.place === "Rovaniemi" && ok.nights.length === 3 && ok.season.months.length === 12);
});

test("town data: aurora tours with links and three dark spots with distances", async () => {
  const t = await auroraTours(ROI);
  assert.ok(t.count > 20, `tours ${t.count}`);
  assert.equal(t.tours.length, 8);
  for (const x of t.tours) {
    assert.match(x.offer, /aurora|northern light|revontul/i);
    assert.ok(x.doorId && x.source?.startsWith("http"));
  }
  const s = await darkSpots(ROI);
  assert.equal(s.spots.length, 3);
  for (const x of s.spots) {
    assert.ok(x.kmFromCentre >= 5 && x.kmFromCentre <= 40);
    assert.ok(!/to the north(-east|-west)? from here/.test(x.townLights), x.townLights);
    assert.ok(x.sourceUrl.startsWith("https://api.lipas.fi/") && x.readAt);
  }
  assert.equal((await darkSpots(findPlace("Levi")!)).spots.length, 0);
});

function placesDeps(answer: (date: string, businessId: string) => Availability | Error, budgetMs = 1000): PlacesDeps & { calls: string[]; kept: Map<string, string> } {
  const kept = new Map<string, string>();
  const calls: string[] = [];
  return {
    calls,
    kept,
    operators: allOperators,
    check: async (i) => {
      calls.push(`${i.businessId} ${i.date} ${i.offer}`);
      const a = answer(i.date, i.businessId);
      if (a instanceof Error) throw a;
      return a;
    },
    store: { getCached: async (k) => kept.get(k) ?? null, setCached: async (k, v) => void kept.set(k, v) },
    now: () => NOW,
    budgetMs,
    later: () => {},
  };
}
const TWO = [
  { date: "2026-12-04", label: "Tonight" },
  { date: "2026-12-05", label: "Tomorrow night" },
];
const base = (date: string, businessId: string) => ({ businessId, date, people: 2, bookingUrl: "https://widgets.bokun.io/online-sales/x/experience/1", sourceUrl: "https://widgets.bokun.io/x", readAt: READ });

test("places: one ordinary aurora tour per Bokun operator, never a private one", () => {
  const picked = allOperators().flatMap((op) => (plainAuroraTour(op) ? [`${op.name}: ${plainAuroraTour(op)!.title}`] : []));
  assert.ok(picked.length >= 2, picked.join(" | "));
  assert.ok(picked.every((t) => /aurora|northern light/i.test(t) && !/private|workshop|levi/i.test(t)), picked.join(" | "));
});

test("places: marks the tours with free places tonight and tomorrow, with times, and keeps the read", async () => {
  const d = placesDeps((date, id) =>
    date === "2026-12-04"
      ? { ...base(date, id), status: "done", available: true, times: [{ time: "20:00", free: true, seatsLeft: 6 }, { time: "09:00", free: true }], pricePerPerson: 89, total: 178, currency: "EUR", note: "Free." }
      : { ...base(date, id), status: "done", available: false, times: [{ time: "20:00", free: false, seatsLeft: 1 }], note: `No room for 2 on ${date}. 20:00: only 1 left.` },
  );
  const p = await tourPlaces(TWO, 2, d);
  assert.equal(p.status, "done");
  if (p.status !== "done") return;
  assert.ok(p.checked.length >= 2 && p.withPlaces.length === p.checked.length);
  const first = p.checked[0];
  assert.equal(first.nights[0].available, true);
  // 09:00 today has already left at 10:00 Finnish time, 20:00 has not.
  assert.deepEqual(first.nights[0].times, [{ time: "20:00", free: true, seatsLeft: 6 }]);
  assert.equal(first.nights[0].line, "Tonight: places at 20:00 (6 left), €89 each.");
  assert.equal(first.nights[1].available, false);
  assert.match(first.nights[1].line, /^Tomorrow night: No room for 2/);
  assert.ok(first.bookingUrl && p.readAt);
  const calls = d.calls.length;
  const again = await tourPlaces(TWO, 2, d);
  assert.equal(again.status, "done");
  assert.equal(d.calls.length, calls, "the second answer comes from the stored read");
});

test("places: a calendar that cannot be read is not guessed and not kept", async () => {
  const d = placesDeps(() => new Error("their system is down"));
  const p = await tourPlaces(TWO, 2, d);
  assert.equal(p.status, "done");
  if (p.status !== "done") return;
  assert.deepEqual(p.withPlaces, []);
  assert.ok(p.checked.every((c) => c.nights.every((n) => n.available === null && /not read/.test(n.line))));
  assert.ok(![...d.kept.keys()].some((k) => !k.endsWith(":lock")));
});

test("places: a slow read answers 'reading' at once, and no nights means the plain list", async () => {
  const slow = placesDeps((date, id) => ({ ...base(date, id), status: "done", available: true, times: [{ time: "20:00", free: true }], note: "Free." }), 5);
  slow.check = () => new Promise((r) => setTimeout(() => r({ ...base("2026-12-04", "x"), status: "done", available: true, times: [], note: "" }), 60));
  const p = await tourPlaces(TWO, 2, slow);
  assert.equal(p.status, "reading");
  assert.match(p.line, /again in 30 seconds/);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal((await tourPlaces(TWO, 2, slow)).status, "done");
  assert.equal((await tourPlaces([], 2, slow)).status, "none");
});
