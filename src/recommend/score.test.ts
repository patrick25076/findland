// Run: pnpm dlx tsx --test src/recommend/score.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contextFor, loadCandidates } from "@/recommend/candidates";
import { MARGIN, rank, view } from "@/recommend/rotate";
import { hardFilters, scoreOne, tradeOff, whyLines, type Candidate, type Context } from "@/recommend/score";
import { simulate } from "@/recommend/simulate";

const readAt = "2026-12-04T08:00:00Z";
const src = <T>(value: T) => ({ value, sourceUrl: "https://operator.example/page", readAt });
const cand = (over: Partial<Candidate> = {}): Candidate => ({
  id: over.operatorKey ?? "op-a",
  operatorKey: "op-a",
  doorId: "door-a",
  business: "A Husky",
  title: "Husky safari 5 km",
  kind: "husky",
  priceEur: 150,
  durationMinutes: 120,
  live: true,
  sourceUrl: "https://operator.example/tour",
  readAt,
  facts: {},
  ...over,
});
const ctx: Context = { today: "2026-12-04", date: "2026-12-05", pricesByKind: { husky: [60, 90, 120, 150, 170, 190, 250] } };

test("hard filters use stated facts only: minimum age, season, group size, car, no places", () => {
  const family = { adults: 2, children: [4] };
  const about = <T>(value: T) => ({ ...src(value), evidence: "On our husky safari." });
  assert.match(hardFilters(cand({ facts: { minimumAge: about(7) } }), family, ctx)[0].reason, /Minimum age 7, your youngest is 4/);
  assert.match(hardFilters(cand({ facts: { season: src("summer" as const) } }), family, ctx)[0].reason, /summer only/);
  assert.match(hardFilters(cand({ facts: { groupSizeMax: about(2) } }), family, ctx)[0].reason, /at most 2 people, you are 3/);
  assert.match(hardFilters(cand({ facts: { needsCar: src("yes" as const) } }), { hasCar: false }, ctx)[0].reason, /Needs a car/);
  assert.equal(hardFilters(cand({ facts: { needsCar: src("yes" as const), hotelPickup: src("yes" as const) } }), { hasCar: false }, ctx).length, 0);
  const full = cand({ availability: { status: "full", date: "2026-12-05", startTimes: [], sourceUrl: "https://operator.example/cal", readAt } });
  assert.match(hardFilters(full, family, ctx)[0].reason, /No places on 2026-12-05/);
  assert.equal(hardFilters(full, family, ctx)[0].sourceUrl, "https://operator.example/cal");
});

test("a missing fact never removes a tour, and a fact about another kind of tour is not used", () => {
  assert.deepEqual(hardFilters(cand(), { adults: 2, children: [2], hasCar: false, avoid: ["crowds"] }, ctx), []);
  const snowmobileAge = { ...src(15), evidence: "Snowmobile drivers must be at least 15 years old." };
  const c = cand({ facts: { minimumAge: snowmobileAge } });
  assert.deepEqual(hardFilters(c, { children: [6] }, ctx), []);
  // It is still said, as something to confirm, with the page it was read on.
  const s = scoreOne(c, { children: [6] }, ctx);
  assert.match(s.confirmFirst[0].line, /minimum age of 15, and your youngest is 6.*confirm/);
  assert.equal(s.confirmFirst[0].sourceUrl, "https://operator.example/page");
  // A limit with no sentence about this kind of tour (a home page, a review) removes nothing either.
  assert.deepEqual(hardFilters(cand({ facts: { minimumAge: src(14), groupSizeMax: src(2) } }), { adults: 2, children: [4] }, ctx), []);
});

test("quality: a part with no data is left out and named, and thin evidence scores lower", () => {
  const rich = scoreOne(cand({ facts: { hotelPickup: src("yes" as const), groupSizeMax: src(8), setting: src("outdoor" as const) } }), undefined, ctx);
  const thin = scoreOne(cand({ priceEur: null, durationMinutes: null, live: false, readAt: undefined }), undefined, ctx);
  assert.ok(rich.quality > thin.quality);
  assert.ok(thin.missing.includes("a price"));
  assert.ok(thin.missing.includes("what travellers say"));
  assert.equal(thin.qualityParts.some((p) => p.name === "price" || p.name === "travellers"), false);
  const said = scoreOne(cand({ travellersSay: { goodShare: 0.9, sources: 6, sourceUrls: ["https://forum.example/t/1"] } }), undefined, ctx);
  assert.ok(said.qualityParts.some((p) => p.name === "travellers" && p.sourceUrl === "https://forum.example/t/1"));
});

test("fit follows the traveller: budget, small child, pace, cold, crowds, no car", () => {
  const cheapShort = cand({ id: "x", priceEur: 60, durationMinutes: 60, facts: { smallChildren: src("yes" as const), hotelPickup: src("yes" as const), groupSizeMax: src(6) } });
  const dearLong = cand({ id: "y", operatorKey: "op-b", priceEur: 250, durationMinutes: 300, facts: { hotelPickup: src("no" as const), groupSizeMax: src(40) } });
  const t = { adults: 2, children: [4], budget: "low" as const, pace: "relaxed" as const, hasCar: false, avoid: ["cold for long", "crowds"] };
  const a = scoreOne(cheapShort, t, ctx);
  const b = scoreOne(dearLong, t, ctx);
  assert.ok(a.fit! > 0.9 && b.fit! < 0.3, `${a.fit} ${b.fit}`);
  assert.deepEqual(a.fitParts.map((p) => p.name).sort(), ["budget", "children", "cold", "crowds", "no car", "pace"]);
  assert.equal(scoreOne(cheapShort, undefined, ctx).fit, null);
  assert.equal(scoreOne(cheapShort, {}, ctx).fit, null);
});

test("why this for you: two or three plain lines, each with a source and a read time, and a trade off against the next", () => {
  const t = { children: [4], budget: 100, hasCar: false };
  const a = scoreOne(cand({ priceEur: 90, facts: { smallChildren: src("yes" as const), hotelPickup: src("yes" as const) } }), t, ctx);
  const b = scoreOne(cand({ operatorKey: "op-b", business: "B Husky", priceEur: 60, durationMinutes: 45, live: false }), t, ctx);
  const why = whyLines(a);
  assert.ok(why.length >= 2 && why.length <= 3);
  for (const w of why) assert.ok(w.line.length > 10 && w.sourceUrl?.startsWith("https://") && w.readAt);
  assert.match(tradeOff(a, b), /Against the next one, Husky safari 5 km \(B Husky\): it costs €30 more per adult, it is 75 minutes longer, only this one has a calendar/);
  assert.equal(view(a, b).whyThisForYou.length, why.length);
});

test("NO POSITION CAN BE BOUGHT: money that reaches Findland cannot move a score", () => {
  const base = cand();
  const paying = { ...base, feeLevel: "premium", creditsPerBooking: 99, walletCredits: 5000, claimed: true, status: "claimed", paidToFindland: 1000, commission: 0.3, freeBookingsLeft: 0, sponsored: true } as Candidate;
  for (const t of [undefined, { budget: "low" as const, children: [3] }]) {
    const a = scoreOne(base, t, ctx);
    const b = scoreOne(paying, t, ctx);
    assert.deepEqual([b.total, b.quality, b.fit], [a.total, a.quality, a.fit]);
  }
  const order = rank([paying, cand({ id: "z", operatorKey: "op-z", priceEur: 60 })], undefined, ctx).list.map((s) => s.c.operatorKey);
  assert.deepEqual(order, ["op-z", "op-a"]);
  // The scoring files may not even name such a thing. This fails the moment someone reads a fee or a wallet here.
  const banned = /\b(fee|fees|feeLevel|wallet|credits?|creditsPerBooking|creem|commission|claimed|paidBy|freeBookings\w*|sponsor\w*|top-?up|isOurs)\b/i;
  for (const file of ["score.ts", "rotate.ts", "traveller.ts", "eat.ts"]) {
    const text = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
    const hit = text.match(banned);
    assert.equal(hit, null, `${file} names "${hit?.[0]}": nothing paid to Findland may enter the score`);
  }
});

test("rotation: equals turn with the day and the caller, a clearly weaker result never passes a clearly better one", () => {
  const equals = ["a", "b", "c", "d"].map((k) => cand({ id: k, operatorKey: `op-${k}`, business: k }));
  const weak = cand({ id: "w", operatorKey: "op-w", priceEur: null, durationMinutes: null, live: false });
  const orders = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const r = rank([...equals, weak], undefined, ctx, { seed: `2026-12-04|caller-${i}` });
    assert.equal(r.closeAtTop, 4);
    assert.equal(r.list.at(-1)!.c.id, "w");
    orders.add(r.list.slice(0, 4).map((s) => s.c.id).join(""));
  }
  assert.ok(orders.size >= 10, `only ${orders.size} different orders`);
  const same = () => rank([...equals, weak], undefined, ctx, { seed: "2026-12-04|caller-1" }).list.map((s) => s.c.id).join("");
  assert.equal(same(), same());
  assert.notEqual(same(), rank([...equals, weak], undefined, ctx, { seed: "2026-12-05|caller-1" }).list.map((s) => s.c.id).join(""));
});

test("one operator appears once: its best tour, the others are kept under alsoFrom", () => {
  const r = rank([cand({ id: "1" }), cand({ id: "2", priceEur: 60 }), cand({ id: "3", operatorKey: "op-b" })], undefined, ctx, { seed: "s" });
  assert.equal(r.list.length, 2);
  assert.equal(r.list.find((s) => s.c.operatorKey === "op-a")!.c.id, "2");
  assert.equal(r.alsoFrom["op-a"].length, 1);
});

test("200 simulated travellers on the real tour data: more operators reach the top three and quality holds", () => {
  const today = "2026-12-04";
  const all = loadCandidates(today);
  assert.ok(all.length > 100);
  assert.equal(all.some((c) => c.doorId.startsWith("door-demo")), false);
  for (const row of simulate(all, contextFor(all, today), ["husky", "aurora", "reindeer", "snowmobile"], 200, today)) {
    assert.equal(row.before.operatorsInTop3, 3);
    assert.ok(row.after.operatorsInTop3 >= 2 * row.before.operatorsInTop3, `${row.kind}: ${row.after.operatorsInTop3} operators`);
    assert.ok(row.dropFromRotationPct <= 2, `${row.kind}: rotation cost ${row.dropFromRotationPct}%`);
    assert.ok(row.after.meanQualityTop3 >= row.before.meanQualityTop3 * 0.98, `${row.kind}: quality ${row.before.meanQualityTop3} to ${row.after.meanQualityTop3}`);
    assert.equal(row.weakerAboveBetter, 0);
    assert.equal(row.sameOperatorTwiceInTop5, 0);
  }
  assert.equal(MARGIN, 0.02);
});

test("children's safety: a baby is never sent on a tour with a stated age limit, or on a snowmobile safari the operator does not say suits them", () => {
  const limit = cand({ facts: { minimumAge: { ...src(3), evidence: "Children from 3 years can join." } } });
  assert.equal(hardFilters(limit, { children: [0] }, ctx).length, 1, "a limit on another page still removes it for a baby");
  const drivers = cand({ facts: { minimumAge: { ...src(15), evidence: "Snowmobile drivers must be at least 15 years old." } } });
  assert.deepEqual(hardFilters(drivers, { children: [0] }, ctx), [], "a driver's age is not a passenger's");
  const sled = cand({ kind: "snowmobile", title: "Snowmobile safari 2 h" });
  assert.match(hardFilters(sled, { children: [1] }, ctx)[0].reason, /do not say a child of 1 can come on a snowmobile safari/);
  assert.deepEqual(hardFilters(cand({ kind: "snowmobile", facts: { smallChildren: src("yes" as const) } }), { children: [1] }, ctx), []);
  const otherTour = scoreOne(cand({ kind: "snowmobile", facts: { smallChildren: src("yes" as const) } }), { children: [0] }, ctx);
  assert.ok(otherTour.fitParts.find((p) => p.name === "children")!.value <= 0.5, "suits small children from another page is not a full fit for a baby");
});
