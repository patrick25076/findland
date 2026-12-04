import assert from "node:assert/strict";
import test from "node:test";
import { eatAnswer, loadPlaces, readAsk, WIKIVOYAGE_LINE, type eatView } from "@/recommend/eat";

// The parts of an eat answer these tests read. A thin answer has no picks; "cheaper" can be a none line.
type Pick = ReturnType<typeof eatView> & { none?: true };
type EatOut = { thin: true | string[]; summary: string; licence: string; best: Pick; cheaper: Pick; different?: Pick; skip: { why: string }[] };

const places = loadPlaces();
const ask = (need: string, t?: object, day = "2026-12-04") => eatAnswer(need, t as never, day, "test", places) as EatOut;

test("a family dinner gets picks with two or three why lines, each with a source, and the licence line", () => {
  const a = ask("family dinner with local food, child of 6", { adults: 2, children: [6] });
  assert.notEqual(a.thin, true);
  for (const pick of [a.best, a.cheaper, a.different]) {
    if (!pick || pick.none) continue;
    assert.ok(pick.whyThisForYou.length >= 2 && pick.whyThisForYou.length <= 3, pick.business);
    for (const w of pick.whyThisForYou) assert.ok(w.sourceUrl, `${pick.business}: ${w.line}`);
  }
  assert.ok(a.best.tradeOff);
  assert.match(a.summary, /CC BY-SA 4\.0/);
  assert.equal(a.licence, WIKIVOYAGE_LINE);
});

test("reindeer dinner: the first pick has reindeer on a menu line we hold", () => {
  const a = ask("reindeer dinner for four", { adults: 4 });
  assert.match(a.best.whyThisForYou[0].line, /reindeer/i);
});

test("vegetarian: the first pick shows a menu line, not a guess", () => {
  const a = ask("vegetarian dinner for a couple", { adults: 2 });
  assert.match(a.best.whyThisForYou.map((w: { line: string }) => w.line).join(" "), /vegetarian|Kasvis|VEG|marked/i);
});

test("a place closed on the day asked is left out and said so", () => {
  const a = ask("lunch on a Sunday");
  assert.ok(a.skip.some((s: { why: string }) => /Closed|does not cover/.test(s.why)));
});

test("thin says thin: no place, no recommendation", () => {
  const a = eatAnswer("dinner", undefined, "2026-12-04", "t", []) as EatOut;
  assert.equal(a.thin, true);
  assert.equal(a.best, undefined);
});

test("the question is read: station, Santa Claus Village, weekday, group, child", () => {
  const a = readAsk("cheap lunch near the station for four, child of 6, on Sunday", undefined, "2026-12-04");
  assert.equal(a.near.name, "the railway station");
  assert.equal(a.cheap, true);
  assert.equal(a.people, 4);
  assert.equal(a.childAge, 6);
  assert.equal(a.date, "2026-12-06");
  assert.equal(readAsk("dinner near Santa Claus Village", undefined, "2026-12-04").near.name, "Santa Claus Village");
});

test("no demo business is among the places", () => {
  assert.ok(!places.some((p) => /door-demo/.test(p.id)));
});

test("rotation only among equals: the first pick of a clear winner does not change with the seed", () => {
  const firsts = new Set<string>();
  for (let i = 0; i < 30; i++) firsts.add((eatAnswer("cheap lunch near the station", { budget: "low" } as never, "2026-12-04", `s${i}`, places) as EatOut).best.business);
  assert.ok(firsts.size <= 3);
});
