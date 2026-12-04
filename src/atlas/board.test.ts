// Run: pnpm dlx tsx --test src/atlas/board.test.ts
// The fixtures are a real tour and its real December calendar, recorded on 4 December 2026. No network is used.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { memoryLimitStore } from "@/availability/limits";
import { BOARD_DAILY_CAP, availabilityFrom, boardDue, boardKey, boardTourFrom, partyPrice, readBoard, refreshBoard, type Board } from "@/atlas/board";
import { boardWanted, planWeekend } from "@/atlas/plan";
import { parseListings } from "@/atlas/wikivoyage";

process.env.ATLAS_FAKE = "1";
const fx = (name: string) => JSON.parse(readFileSync(path.join(process.cwd(), "src", "atlas", "fixtures", name), "utf8"));
const NOW = Date.parse("2026-12-04T08:00:00Z");
const HUSKY = { doorId: "osm-node-11341113313", productId: 1146625, title: "Arctic Paws" };
const wanted = boardWanted("2026-12-04");
const husky = wanted.find((w) => w.productId === HUSKY.productId) ?? HUSKY;
const tour = () => boardTourFrom(husky, fx("bokun-tour.json"), [fx("bokun-month.json")], "2026-12-04", "2026-12-04T08:00:00.000Z")!;

test("board: one read gives the days, the start times, the seats and the price of every ticket type", () => {
  const t = tour();
  assert.equal(t.limited, true);
  assert.deepEqual(t.tickets.map((x) => x.title), ["Adult", "Child (3 - 12)", "Infant (0 - 2)"]);
  assert.deepEqual(Object.keys(t.days), ["2026-12-05", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
  assert.deepEqual(t.days["2026-12-05"].p, { "899811": 65, "720663": 55, "768295": 0 });
  assert.deepEqual(t.days["2026-12-05"].slots.filter((s) => s.open).map((s) => [s.t, s.s]), [["13:45", 1], ["14:45", 6], ["15:15", 10]]);
});

test("board: the answer for a date and a group is what check_availability would say", () => {
  const t = tour();
  const two = availabilityFrom(t, "2026-12-05", 2)!;
  assert.equal(two.available, true);
  assert.deepEqual(two.times.filter((x) => x.free).map((x) => x.time), ["14:45", "15:15"]);
  assert.equal(two.times.find((x) => x.time === "13:45")!.note, "only 1 left");
  assert.equal(two.pricePerPerson, 65);
  assert.equal(two.total, 130);
  assert.equal(two.readAt, "2026-12-04T08:00:00.000Z");
  assert.match(two.bookingUrl!, /^https:\/\/widgets\.bokun\.io\/online-sales\//);
  assert.deepEqual(availabilityFrom(t, "2026-12-05", 1)!.times.filter((x) => x.free).map((x) => x.time), ["13:45", "14:45", "15:15"]);
  const eight = availabilityFrom(t, "2026-12-05", 8)!;
  assert.deepEqual(eight.times.filter((x) => x.free).map((x) => x.time), ["15:15"]);
  const sunday = availabilityFrom(t, "2026-12-06", 2)!;
  assert.equal(sunday.available, false);
  assert.match(sunday.note, /nothing on sale that day/);
  assert.ok(sunday.otherFreeDates!.includes("2026-12-05"));
  assert.equal(availabilityFrom(t, "2026-12-20", 2), null, "a day the read does not cover is not answered");
  assert.equal(availabilityFrom(t, "2026-12-05", 13)!.available, false, "more people than one booking takes");
});

function fakeSystem(status = 200) {
  const calls: string[] = [];
  const fetch = (async (url: string | URL | Request) => {
    calls.push(String(url));
    if (status !== 200) return new Response("no", { status });
    return Response.json(/\/\d{4}\/\d{1,2}\?/.test(String(url)) ? fx("bokun-month.json") : fx("bokun-tour.json"));
  }) as typeof globalThis.fetch;
  return { calls, fetch };
}

test("refresh: reads the tours that are due, keeps them, and a second run reads nothing", async () => {
  const store = memoryLimitStore();
  const sys = fakeSystem();
  const deps = { fetch: sys.fetch, store, now: () => NOW, gate: async () => {} };
  const some = wanted.slice(0, 5);
  const first = await refreshBoard(some, { budgetMs: 60_000 }, deps);
  assert.deepEqual([first.ran, first.read, first.failed, first.stillDue, first.readsToday], [true, 5, 0, 0, 5]);
  assert.equal(sys.calls.length, 10, "the tour and one month for each");
  assert.ok(sys.calls.every((u) => u.startsWith("https://widgets.bokun.io/widgets/")), "only the two read addresses of the booking widget");
  const board = (await readBoard(store))!;
  assert.equal(Object.keys(board.tours).length, 5);
  assert.equal(boardDue(board, some, NOW + 60 * 60_000), 0);
  assert.equal(boardDue(board, some, NOW + 3 * 3_600_000), 5);
  const again = await refreshBoard(some, { budgetMs: 60_000 }, deps);
  assert.equal(again.read, 0);
  assert.equal(sys.calls.length, 10);
  const later = await refreshBoard(some, { budgetMs: 60_000 }, { ...deps, now: () => NOW + 3 * 3_600_000 });
  assert.equal(later.read, 5);
  assert.equal(sys.calls.length, 15, "the tour's facts are kept for a day: one request for each tour");
});

test("refresh: a refusal stops every read for an hour, a running refresh keeps others out, the daily cap holds", async () => {
  const store = memoryLimitStore();
  const no = fakeSystem(429);
  const deps = { fetch: no.fetch, store, now: () => NOW, gate: async () => {} };
  const out = await refreshBoard(wanted.slice(0, 5), { budgetMs: 60_000 }, deps);
  assert.equal(no.calls.length, 1);
  assert.match(out.why!, /429/);
  const next = await refreshBoard(wanted.slice(0, 5), { budgetMs: 60_000 }, { ...deps, fetch: fakeSystem().fetch });
  assert.equal(next.ran, false);

  const busy = memoryLimitStore();
  await busy.claim("atlas:board:lock", 60);
  assert.equal((await refreshBoard(wanted.slice(0, 5), { budgetMs: 60_000 }, { ...deps, store: busy })).why, "another refresh is running");

  const capped = memoryLimitStore();
  await capped.setCached("atlas:board:day:2026-12-04", String(BOARD_DAILY_CAP), 60);
  const sys = fakeSystem();
  const full = await refreshBoard(wanted.slice(0, 5), { budgetMs: 60_000 }, { ...deps, fetch: sys.fetch, store: capped });
  assert.equal(sys.calls.length, 0);
  assert.match(full.why!, /cap/);
});

test("plan_weekend with the board: a tour with room and its start time, and no live read", async () => {
  const board: Board = { v: 1, tours: { [boardKey(husky.doorId, husky.productId)]: tour() } };
  let checks = 0;
  const out = await planWeekend(
    { arrival: "2026-12-05T08:00", departure: "2026-12-06T18:00", people: 2, interests: ["husky"], budget: "low" },
    {
      now: () => NOW,
      board: async () => board,
      refresh: async () => null,
      check: async () => {
        checks++;
        throw new Error("no live read with the board");
      },
      aurora: async () => ({ error: "not used in this test" }),
      conditions: async () => ({ error: "not used in this test" }),
      guide: async () => ({ listings: parseListings("* {{see\n| name=Arktikum Science Centre | hours=Tue–Sun | price=€18 | lat=66.5084 | long=25.7\n| content=Museum.\n}}\n"), readAt: "2026-12-04T08:00:00.000Z", live: false }),
      town: async () => ({ doors: [], centre: null }),
      later: () => {},
    },
  );
  assert.ok(!("error" in out));
  assert.equal(checks, 0);
  const line = out.days.flatMap((d) => d.lines).find((l) => l.type === "activity")!;
  assert.equal(line.availability.status, "free");
  assert.equal(line.when, "14:45");
  assert.equal(line.pricePerPersonEur, 65);
  assert.match(line.availability.line, /Read from the operator's booking system at 10:00 Finnish time, 0 minutes ago/);
  assert.equal(line.readAt, "2026-12-04T08:00:00.000Z");
});

test("child prices: the tickets and prices the operator's booking system states, by the child's age", async () => {
  const t = tour();
  assert.deepEqual(partyPrice(t, "2026-12-05", 3, [4]), {
    tickets: [{ ticket: "Adult", count: 2, eachEur: 65 }, { ticket: "Child (3 - 12)", count: 1, eachEur: 55 }],
    totalEur: 185,
    noTicketForAges: [],
    ticketTypes: ["Adult", "Child (3 - 12)", "Infant (0 - 2)"],
  });
  assert.equal(partyPrice(t, "2026-12-05", 4, [1, 15])!.totalEur, 195, "an infant ticket at 0 and a 15 year old on an adult ticket");
  assert.deepEqual(partyPrice(t, "2026-12-05", 4, [1, 15])!.noTicketForAges, []);
  assert.equal(partyPrice(t, "2026-12-06", 3, [4]), null, "no price on a day with nothing on sale");
  const noInfants = { ...t, tickets: t.tickets.filter((x) => x.type !== "INFANT") };
  assert.deepEqual(partyPrice(noInfants, "2026-12-05", 3, [1])!.noTicketForAges, [1]);
  assert.equal(partyPrice(noInfants, "2026-12-05", 3, [1])!.totalEur, 130, "a baby with no ticket is never priced as an adult");

  const board: Board = { v: 1, tours: { [boardKey(husky.doorId, husky.productId)]: t } };
  const out = await planWeekend(
    { arrival: "2026-12-05T08:00", departure: "2026-12-06T18:00", people: 3, childAges: [4], interests: ["husky"], budget: "low" },
    {
      now: () => NOW,
      board: async () => board,
      refresh: async () => null,
      aurora: async () => ({ error: "not used in this test" }),
      conditions: async () => ({ error: "not used in this test" }),
      guide: async () => ({ listings: [], readAt: "2026-12-04T08:00:00.000Z", live: false }),
      town: async () => ({ doors: [], centre: null }),
      later: () => {},
    },
  );
  assert.ok(!("error" in out));
  const line = out.days.flatMap((d) => d.lines).find((l) => l.type === "activity")!;
  assert.equal(line.priceTotalEur, 185);
  assert.deepEqual(line.tickets, [{ ticket: "Adult", count: 2, eachEur: 65 }, { ticket: "Child (3 - 12)", count: 1, eachEur: 55 }]);
  assert.ok(line.notes.some((n) => /Child \(3 - 12\) 55 euro/.test(n)));
  assert.equal(out.cost.activitiesForEverybodyEur.ofThePicksAsShown, 185);
  assert.match(out.cost.childPrices!, /^1 of 1 paid lines use the child tickets/);
});
