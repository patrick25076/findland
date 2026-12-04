// Run: pnpm dlx tsx --test src/safety/high-limits.test.ts
// The owner's decision of 4 December: limits are really high. They stop a very aggressive script and never
// slow a real person, a whole train on one wifi or the team testing hard.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAILY_CAP as KIWI_PER_DAY } from "@/atlas/kiwi";
import { DAILY_CAP as BROWSER_CHECKS_PER_DAY } from "@/availability/limits";
import { refusalFor, withCaller } from "@/safe/guard";
import { gated } from "@/safe/gate";
import { ADDRESS_PER_MINUTE, BOOKINGS_PER_DAY, PER_MINUTE, PROXY_BOOKINGS_PER_DAY, PROXY_PER_MINUTE, callerOf, checkLimit, type Counter } from "@/safe/limits";
import { whoCalls } from "@/stats/count-calls";
import { KEENABLE_PER_DAY, PROXY_PEOPLE, TOOL_PER_DAY } from "./spend";
import { CALLS_PER_WINDOW, IN_FLIGHT_SECONDS, newStageWindow, takeStageCall } from "./stage-call-cap";
import { isTeamPass } from "./team-pass";

// Never the real store: the counter of the guard is made on first use, from these variables.
for (const k of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) delete process.env[k];

function counter(): Counter {
  const keys = new Map<string, number>();
  return {
    async incr(key) {
      keys.set(key, (keys.get(key) ?? 0) + 1);
      return keys.get(key)!;
    },
  };
}
const now = new Date("2026-12-04T10:00:20Z");
const from = (ip: string, agent: string) => callerOf(new Headers({ "x-forwarded-for": ip, "user-agent": agent }));

test("the numbers are the ones the owner decided", () => {
  assert.deepEqual(
    { PER_MINUTE, ADDRESS_PER_MINUTE, PROXY_PER_MINUTE, BOOKINGS_PER_DAY, PROXY_BOOKINGS_PER_DAY, PROXY_PEOPLE, BROWSER_CHECKS_PER_DAY, KIWI_PER_DAY, KEENABLE_PER_DAY },
    { PER_MINUTE: 120, ADDRESS_PER_MINUTE: 1500, PROXY_PER_MINUTE: 3000, BOOKINGS_PER_DAY: 60, PROXY_BOOKINGS_PER_DAY: 5000, PROXY_PEOPLE: 200, BROWSER_CHECKS_PER_DAY: 1500, KIWI_PER_DAY: 600, KEENABLE_PER_DAY: 20_000 },
  );
  assert.deepEqual(TOOL_PER_DAY, {
    find_businesses: 1500,
    local_tips: 1500,
    compare_offers: 600,
    aurora_outlook: 600,
    price_outlook: 600,
    recommend: 600,
    ask_business: 200,
    check_availability: 200,
    get_there: 60,
    plan_weekend: 60,
  });
});

test("200 quick honest calls from one address in one minute all pass: four people, 50 each, every kind of tool", async () => {
  const c = counter();
  const tools = ["find_businesses", "get_door", "compare_offers", "local_tips", "aurora_outlook"];
  for (let i = 0; i < 200; i++) {
    const hit = await checkLimit(from("203.0.113.7", `assistant-${i % 4}`), tools[i % tools.length], c, now);
    assert.equal(hit, null, `call ${i + 1}: ${hit?.message}`);
  }
});

test("a whole train on one wifi: 60 people, 20 calls each in the same minute, nobody sees a limit", async () => {
  const c = counter();
  for (let i = 0; i < 1200; i++) assert.equal(await checkLimit(from("203.0.113.7", `phone-${i % 60}`), "find_businesses", c, now), null, `call ${i + 1}`);
});

test("the team testing hard: one person, 100 calls in a minute and 50 booking plans in a day, no limit", async () => {
  const c = counter();
  const me = from("203.0.113.7", "Claude");
  for (let i = 0; i < 100; i++) assert.equal(await checkLimit(me, "recommend", c, now), null);
  for (let i = 0; i < 50; i++) assert.equal(await checkLimit(me, "request_booking", c, new Date(now.getTime() + 60_000)), null);
});

test("our public server without user ids: 2,500 calls in one minute pass", async () => {
  delete process.env.MCP_PROXY_KEY;
  const c = counter();
  const server = from("198.51.100.1", "findland-mcp/1.0");
  for (let i = 0; i < 2500; i++) assert.equal(await checkLimit(server, "get_door", c, now), null, `call ${i + 1}`);
});

test("a very aggressive script is still stopped, with a plain message that says when to try again", async () => {
  const c = counter();
  const bot = from("203.0.113.66", "script");
  let hit: Awaited<ReturnType<typeof checkLimit>> = null;
  for (let i = 0; i < PER_MINUTE + 1; i++) hit = await checkLimit(bot, "find_businesses", c, now);
  assert.match(hit?.message ?? "", /^Too many requests: .*Wait a minute, then call again\. Nothing is wrong with the request itself\.$/);
  assert.ok((hit?.retryAfterSeconds ?? 0) > 0 && (hit?.retryAfterSeconds ?? 0) <= 60);
});

test("a slow or broken store never blocks a call", async () => {
  const broken: Counter = { incr: async () => Promise.reject(new Error("store down")) };
  const never: Counter = { incr: () => new Promise((done) => setTimeout(() => done(1), 2400)) };
  assert.equal(await checkLimit(from("203.0.113.7", "Claude"), "find_businesses", broken, now), null);
  const t0 = Date.now();
  assert.equal(await checkLimit(from("203.0.113.7", "Claude"), "find_businesses", never, now), null);
  assert.ok(Date.now() - t0 < 2200, "a read waits at most 1.5 seconds for the store");
});

const TEAM = { TEAM_PASSES: " team-code-one-1234 ,team-code-two-5678,short" };

test("a team code is known whatever its place in the list, and nothing else is", () => {
  assert.equal(isTeamPass("team-code-one-1234", TEAM), true);
  assert.equal(isTeamPass("team-code-two-5678", TEAM), true);
  assert.equal(isTeamPass("  team-code-two-5678 ", TEAM), true);
  for (const bad of ["team-code-one-123", "TEAM-CODE-ONE-1234", "short", "", ",", "team-code-one-1234,team-code-two-5678", undefined, 12345678, null]) {
    assert.equal(isTeamPass(bad, TEAM), false, String(bad));
  }
  assert.equal(isTeamPass("team-code-one-1234", {}), false, "no variable: nobody is the team");
  assert.equal(isTeamPass("", { TEAM_PASSES: "" }), false);
  assert.equal(isTeamPass("        ", { TEAM_PASSES: "        ,," }), false);
});

test("a call with a team code skips the limits per person, a call without it does not", async () => {
  process.env.TEAM_PASSES = TEAM.TEAM_PASSES;
  try {
    const ask = (input: object) =>
      withCaller(async () => refusalFor("get_door", input))(new Request("https://findland.app/api/mcp", { headers: { "x-forwarded-for": "203.0.113.200", "user-agent": "high-limits-test" } }));
    for (let i = 0; i < PER_MINUTE + 80; i++) assert.equal(await ask({ doorId: "door-demo-husky", pass: "team-code-two-5678" }), null, `team call ${i + 1}`);
    let refused = 0;
    for (let i = 0; i < PER_MINUTE + 80; i++) if (await ask({ doorId: "door-demo-husky", pass: "not-a-team-code" })) refused++;
    assert.ok(refused >= 1, "a stranger with a made up code has the usual limit");
  } finally {
    delete process.env.TEAM_PASSES;
  }
});

test("/stats still leaves internal calls out by the header", () => {
  assert.equal(whoCalls(new Headers({ "x-findland-internal": "1" })).internal, true);
  assert.equal(whoCalls(new Headers({ "user-agent": "Claude" })).internal, false);
});

function memory() {
  const kept = new Map<string, string>();
  return { getCached: async (k: string) => kept.get(k) ?? null, setCached: async (k: string, v: string) => void kept.set(k, v) };
}

test("stage calls: one call in flight at a time, the next starts when the first is answered", async () => {
  const cache = memory();
  const open = new Set(["b1"]);
  let t = Date.parse("2026-12-04T18:00:00Z");
  const d = { cache, counter: counter(), stillOpen: async (id: string) => open.has(id), now: () => t };
  await newStageWindow(cache, t);
  assert.equal(await takeStageCall("b1", d), null);
  assert.match((await takeStageCall("b2", d)) ?? "", /one call at a time/);
  open.delete("b1");
  open.add("b3");
  assert.equal(await takeStageCall("b3", d), null, "the first call was answered");
  t += (IN_FLIGHT_SECONDS + 1) * 1000;
  assert.equal(await takeStageCall("b4", d), null, "a call nobody answered stops counting after two minutes");
});

test("stage calls: 6 per ON window, and a new press of the switch gives 6 more", async () => {
  const cache = memory();
  let t = Date.parse("2026-12-04T18:00:00Z");
  const d = { cache, counter: counter(), stillOpen: async () => false, now: () => t };
  await newStageWindow(cache, t);
  for (let i = 0; i < CALLS_PER_WINDOW; i++) assert.equal(await takeStageCall(`b${i}`, d), null, `call ${i + 1}`);
  assert.match((await takeStageCall("b7", d)) ?? "", /6 calls of this stage window are used/);
  t += 60_000;
  await newStageWindow(cache, t);
  assert.equal(await takeStageCall("b8", d), null);
});

test("stage calls: a store that does not answer starts no call", async () => {
  const d = { cache: { getCached: async () => Promise.reject(new Error("down")), setCached: async () => {} }, counter: counter(), stillOpen: async () => false };
  assert.match((await takeStageCall("b1", d)) ?? "", /did not answer/);
});

test("the gate asks the cap before a call and never before a form, and a full cap starts no call", async () => {
  const sent: string[] = [];
  const channel = { send: async (door: { id: string }) => (sent.push(door.id), { ref: "r" }) };
  const door = { id: "door-demo-husky" } as Parameters<ReturnType<typeof gated>["send"]>[0];
  const booking = { id: "b1" } as Parameters<ReturnType<typeof gated>["send"]>[1];
  const asked: string[] = [];
  const full = gated("call", channel, async () => true, async (id) => (asked.push(id), "the 6 calls of this stage window are used"));
  await assert.rejects(full.send(door, booking), /blocked: the 6 calls of this stage window are used, no call was started/);
  assert.deepEqual(sent, []);
  assert.deepEqual(asked, ["b1"]);
  await gated("call", channel, async () => true, async () => null).send(door, booking);
  await gated("form", channel, async () => true, async () => "never asked").send(door, booking);
  assert.equal(sent.length, 2);
});
