// Run: pnpm dlx tsx --test src/recommend/for-traveller.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findBusinesses } from "@/app/api/mcp/tools";
import { huskyDoorFixed } from "@/demo-husky/farm";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { planArgsFor } from "@/recommend/for-traveller";
import { recommend } from "@/recommend/recommend";
import { stageOnCache } from "@/safe/stage-calls";

const offCache: ReturnType<typeof stageOnCache> = { getCached: async () => null, setCached: async () => {} };
async function services(cache = offCache) {
  const store = new FakeStore();
  await store.saveDoor(huskyDoorFixed());
  return { store, wallet: new FakeWallet(30), doorBuilder: new FakeDoorBuilder(), cache } as unknown as Parameters<typeof findBusinesses>[1];
}
type Found = { businesses: { doorId: string; forYou?: { whyThisForYou: { line: string; sourceUrl?: string }[] } }[]; forTraveller?: { leftOut: unknown[]; method: string } };
// The parts of a recommend answer these tests read. "cheaper" can be a none line with no tour.
type TourPick = {
  doorId: string;
  tour: { title: string };
  kindOfTour: string;
  pricePerAdultEur: number;
  sourceUrl: string;
  readAt: string;
  whyThisForYou: { line: string; sourceUrl?: string }[];
  tradeOff: string;
  availability: { status: string; line: string };
};
type NoPick = { none: true; line: string; tour?: undefined };
type Answered = {
  kind: string;
  best: TourPick;
  cheaper: TourPick | NoPick;
  different: TourPick;
  bookFirst: { checked: boolean; doorId?: string; line: string };
  skip: { doorId: string; why: string; sourceUrl?: string }[];
  method: string;
};
type Thin = { thin?: boolean; best?: unknown };

test("find_businesses: the team's demo farm is not shown to a traveller, stage calls on shows it, its exact id finds it", async () => {
  const off = (await findBusinesses({ query: "husky safari", town: "Rovaniemi" }, await services())) as Found;
  assert.ok(off.businesses.length > 0);
  assert.equal(off.businesses.some((b) => b.doorId.startsWith("door-demo")), false);
  const on = (await findBusinesses({ query: "husky safari", town: "Rovaniemi" }, await services(stageOnCache()))) as Found;
  assert.equal(on.businesses[0].doorId, "door-demo-husky");
  const byId = (await findBusinesses({ query: "husky door-demo-husky", town: "Rovaniemi" }, await services())) as Found;
  assert.ok(byId.businesses.some((b) => b.doorId === "door-demo-husky"));
});

test("find_businesses with a traveller: five real businesses, one per operator, each with why and a source; without it nothing is added", async () => {
  const s = await services();
  const plain = (await findBusinesses({ query: "husky safari", town: "Rovaniemi" }, s)) as Found;
  assert.equal(plain.forTraveller, undefined);
  assert.equal(plain.businesses[0].forYou, undefined);
  const out = (await findBusinesses({ query: "husky safari", town: "Rovaniemi", traveller: { adults: 2, children: [4], budget: "low", hasCar: false } }, s)) as Found;
  assert.equal(out.businesses.length, 5);
  assert.equal(out.businesses.some((b) => b.doorId.startsWith("door-demo")), false);
  assert.match(out.forTraveller!.method, /No operator can pay for a place/);
  const scored = out.businesses.filter((b) => b.forYou);
  assert.ok(scored.length >= 3);
  for (const b of scored) {
    assert.ok(b.forYou!.whyThisForYou.length >= 2 && b.forYou!.whyThisForYou.length <= 3);
    for (const w of b.forYou!.whyThisForYou) assert.ok(w.sourceUrl?.startsWith("http"), `${b.doorId}: a why line without a source`);
  }
});

test("plan_weekend takes people, children, interests and budget from traveller, and what was set by hand wins", () => {
  const stay: { arrival: string; departure: string; people?: number; traveller?: Parameters<typeof planArgsFor>[0]["traveller"] } = { arrival: "2026-12-05", departure: "2026-12-07", traveller: { adults: 2, children: [4, 9], budget: 90, interests: ["husky"] } };
  const a = planArgsFor(stay);
  assert.deepEqual(a, { arrival: "2026-12-05", departure: "2026-12-07", people: 4, childAges: [4, 9], interests: ["husky"], budget: "low" });
  const b = planArgsFor({ people: 6, budget: "high" as const, traveller: { adults: 2, budget: "low" } });
  assert.deepEqual(b, { people: 6, budget: "high", childAges: undefined, interests: undefined });
});

test("recommend: best, cheaper, different, what to book first from live calendars, what to skip, all with sources", async () => {
  const readAt = "2026-12-04T10:00:00.000Z";
  const seen: string[] = [];
  const out = (await recommend(
    { need: "husky safari", traveller: { adults: 2, children: [4], budget: "mid", hasCar: false, dates: { from: "2026-12-05" } } },
    {
      now: () => Date.parse("2026-12-04T10:00:00Z"),
      seed: () => "2026-12-04|test",
      later: () => {},
      check: async ({ businessId, date, people }) => {
        seen.push(businessId);
        const n = seen.length;
        const base = { businessId, date, people, note: "read", sourceUrl: "https://booking.example/cal", readAt, bookingUrl: "https://booking.example/book" };
        // The first one read is full. The others are free, the second with one start time only.
        if (n === 1) return { ...base, status: "done" as const, available: false, times: [] };
        return { ...base, status: "done" as const, available: true, times: (n === 2 ? ["10:00"] : ["10:00", "12:00", "14:00"]).map((time) => ({ time, free: true, seatsLeft: 6 })) };
      },
    },
  )) as Answered;
  assert.equal(out.kind, "husky safari");
  // Three calendars in the first round, then the new best and cheaper pick when they were not read yet.
  assert.ok(seen.length >= 3 && seen.length <= 5, `${seen.length} calendars read`);
  assert.equal(out.best.availability.status, "free");
  assert.match(out.best.availability.line, /Free for 3 on 2026-12-05 at 10:00/);
  // The full one is not the pick, and it is listed under skip with the calendar as its source.
  assert.notEqual(out.best.doorId, seen[0]);
  assert.ok(out.skip.some((x) => x.doorId === seen[0] && /No places on 2026-12-05/.test(x.why) && x.sourceUrl === "https://booking.example/cal"));
  assert.equal(out.bookFirst.checked, true);
  assert.equal(out.bookFirst.doorId, seen[1]);
  assert.match(out.bookFirst.line, /1 free start time left on 2026-12-05.*1 of the \d calendars we read is already full/);
  for (const pick of [out.best, out.cheaper, out.different].filter((x): x is TourPick => Boolean(x.tour))) {
    assert.ok(pick.sourceUrl.startsWith("http") && pick.readAt, "a pick without a source or a read time");
    assert.ok(pick.whyThisForYou.length >= 2 && pick.whyThisForYou.length <= 3);
    assert.equal(String(pick.doorId).startsWith("door-demo"), false);
  }
  assert.notEqual(out.different.kindOfTour, "husky");
  if (out.cheaper.tour) assert.ok(out.cheaper.pricePerAdultEur < out.best.pricePerAdultEur);
  else assert.match(out.cheaper.line, /No tour at least 10% cheaper/);
  assert.match(out.best.tradeOff, /^Against the next one/);
  assert.match(out.method, /No operator can pay for a place/);
});

test("recommend says so plainly when it holds nothing, and guesses nothing", async () => {
  const none = (await recommend({ need: "best pizza" })) as Thin;
  assert.equal(none.thin, true);
  assert.equal(none.best, undefined);
  const noDates = (await recommend({ need: "northern lights" }, { seed: () => "s" })) as Answered;
  assert.equal(noDates.bookFirst.checked, false);
  assert.match(noDates.bookFirst.line, /No dates were given/);
  assert.equal(noDates.best.availability.status, "not checked");
});

test("find_businesses with no traveller: evidence order, the first pick turns only among results within 2%, quality holds", async () => {
  const { firstPicks } = await import("../../scripts/recommend/callers");
  const quiet = console.log;
  console.log = () => {};
  const each = await firstPicks(120, "best husky safari", (i) => ({ "x-forwarded-for": `10.0.${i >> 8}.${i & 255}`, "user-agent": "t" }));
  const unmarked = await firstPicks(20, "best husky safari", () => ({ "x-forwarded-for": "10.9.9.9", "user-agent": "findland-mcp/1.0" }));
  assert.ok(each.rows.length >= 2, "more than one operator comes first");
  for (const r of each.rows) assert.ok(r.quality >= each.best * 0.98, `${r.name} came first with quality ${r.quality}, best is ${each.best}`);
  assert.equal(each.rows.some((r) => /demo|Hankikoira/i.test(r.name)), false);
  // One caller on one day always gets the same order.
  assert.equal(unmarked.rows.length, 1);
  // The connector's rotation mark turns the order for people it cannot tell apart otherwise, and only for the connector.
  const turned = await firstPicks(60, "best husky safari", (i) => ({ "x-forwarded-for": "10.9.9.9", "user-agent": "findland-mcp/1.0", "x-findland-rotate": `session-${1000 + i}` }));
  assert.ok(turned.rows.length >= 2);
  const notConnector = await firstPicks(20, "best husky safari", (i) => ({ "x-forwarded-for": "10.9.9.9", "user-agent": "someone", "x-findland-rotate": `session-${1000 + i}` }));
  assert.equal(notConnector.rows.length, 1);
  console.log = quiet;
});
