// Run: pnpm dlx tsx --test src/safety/spend.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ADDRESS_PER_MINUTE, BOOKINGS_PER_DAY, PER_MINUTE, PROXY_PER_MINUTE, callerOf, checkLimit, type Counter } from "@/safe/limits";
import { sharedTurn, StoreDown, TooBusy } from "@/keenable/limit";
import { ADDRESS_PEOPLE, PROXY_PEOPLE, TOOL_PER_DAY, resetSpendGates, spendGate } from "./spend";

function counter(): Counter & { keys: Map<string, number> } {
  const keys = new Map<string, number>();
  return {
    keys,
    async incr(key) {
      keys.set(key, (keys.get(key) ?? 0) + 1);
      return keys.get(key)!;
    },
  };
}
const now = new Date("2026-12-04T10:00:20Z");
const from = (ip: string, agent: string, more: Record<string, string> = {}) => callerOf(new Headers({ "x-forwarded-for": ip, "user-agent": agent, ...more }));

test("a new client name from the same address does not start a new budget", async () => {
  const c = counter();
  let refused = 0;
  // A script that sends every call under a new name: each name has its own 120 a minute, the address has 1,500.
  for (let i = 0; i < ADDRESS_PER_MINUTE + 20; i++) {
    if (await checkLimit(from("203.0.113.7", `bot-${i}`), "get_door", c, now)) refused++;
  }
  assert.equal(refused, 20);
  assert.equal(await checkLimit(from("203.0.113.8", "Claude"), "get_door", c, now), null, "another address is not touched");
});

test("one honest user gets 120 a minute", async () => {
  const c = counter();
  const me = from("203.0.113.7", "Claude");
  for (let i = 0; i < PER_MINUTE; i++) assert.equal(await checkLimit(me, "get_door", c, now), null);
  assert.ok(await checkLimit(me, "get_door", c, now));
});

test("pretending to be our public server under many names shares one wide budget per address", async () => {
  delete process.env.MCP_PROXY_KEY;
  const c = counter();
  let refused = 0;
  for (let i = 0; i < PROXY_PER_MINUTE + 15; i++) {
    if (await checkLimit(from("203.0.113.7", `findland-mcp/${i}`, { "x-findland-caller": `user-${i}-abcdef` }), "get_door", c, now)) refused++;
  }
  assert.equal(refused, 15);
});

test("with MCP_PROXY_KEY set, the name alone gives no wide budget", async () => {
  process.env.MCP_PROXY_KEY = "proxy-secret-for-tests";
  try {
    const liar = from("203.0.113.7", "findland-mcp/1.0", { "x-findland-caller": "user-123456" });
    assert.equal(liar.proxy, false);
    assert.equal(liar.forwarded, undefined);
    const wrong = from("203.0.113.7", "findland-mcp/1.0", { "x-findland-proxy-key": "guess" });
    assert.equal(wrong.proxy, false);
    const ours = from("203.0.113.7", "findland-mcp/1.0", { "x-findland-proxy-key": "proxy-secret-for-tests", "x-findland-caller": "user-123456" });
    assert.equal(ours.proxy, true);
    assert.ok(ours.forwarded);
    const c = counter();
    for (let i = 0; i < PER_MINUTE; i++) assert.equal(await checkLimit(liar, "get_door", c, now), null);
    assert.ok(await checkLimit(liar, "get_door", c, now), "the liar is an ordinary caller: 120 a minute");
  } finally {
    delete process.env.MCP_PROXY_KEY;
  }
});

test("one person gets 200 ask_business a day, then a plain refusal, and other tools still work", async () => {
  const c = counter();
  const me = from("203.0.113.7", "Claude");
  let refused: Awaited<ReturnType<typeof checkLimit>> = null;
  let ok = 0;
  // Spread over minutes so the limit per minute is not what stops it.
  for (let i = 0; i < TOOL_PER_DAY.ask_business + 1; i++) {
    const at = new Date(now.getTime() + Math.floor(i / 20) * 60_000);
    refused = await checkLimit(me, "ask_business", c, at);
    if (!refused) ok++;
  }
  assert.equal(ok, TOOL_PER_DAY.ask_business);
  assert.match(refused?.message ?? "", /200 ask_business calls a day/);
  assert.ok((refused?.retryAfterSeconds ?? 0) > 60);
  assert.equal(await checkLimit(me, "get_door", c, new Date(now.getTime() + 3_600_000)), null);
  assert.equal(await checkLimit(from("203.0.113.9", "Claude"), "ask_business", c, now), null, "another person is not touched");
  for (const key of c.keys.keys()) assert.ok(!key.includes("203.0.113"), key);
});

test("a new client name on every call does not dodge the daily count: the address has its own", async () => {
  const c = counter();
  const cap = TOOL_PER_DAY.plan_weekend * ADDRESS_PEOPLE;
  let ok = 0;
  for (let i = 0; i < cap + 25; i++) {
    const at = new Date(now.getTime() + Math.floor(i / 200) * 60_000);
    if (!(await checkLimit(from("203.0.113.7", `rotating-${i}`), "plan_weekend", c, at))) ok++;
  }
  assert.equal(ok, cap);
  let plans = 0;
  for (let i = 0; i < BOOKINGS_PER_DAY * ADDRESS_PEOPLE + 25; i++) {
    const at = new Date(now.getTime() + 3_600_000 + Math.floor(i / 200) * 60_000);
    if (!(await checkLimit(from("203.0.113.50", `rotating-${i}`), "request_booking", c, at))) plans++;
  }
  assert.equal(plans, BOOKINGS_PER_DAY * ADDRESS_PEOPLE);
});

test("our public server without a user id gets many people's worth, not one person's", async () => {
  delete process.env.MCP_PROXY_KEY;
  const c = counter();
  const proxy = from("198.51.100.1", "findland-mcp/1.0");
  for (let i = 0; i < 200; i++) {
    const at = new Date(now.getTime() + Math.floor(i / 20) * 60_000);
    assert.equal(await checkLimit(proxy, "get_there", c, at), null, `call ${i}`);
  }
  assert.ok(TOOL_PER_DAY.get_there * PROXY_PEOPLE >= 1000);
});

test("every tool that spends money has a daily count per person", () => {
  for (const tool of ["ask_business", "check_availability", "get_there", "plan_weekend", "find_businesses"]) assert.ok(TOOL_PER_DAY[tool] > 0, tool);
});

test("the daily cap of a service refuses once it is reached, answers from memory, and starts again the next day", async () => {
  resetSpendGates();
  const c = counter();
  let day = new Date("2026-12-04T10:00:00Z");
  const gate = spendGate("test-service", 5, () => c, () => day);
  const answers = Array.from({ length: 8 }, () => gate.allow());
  assert.deepEqual(answers, [true, true, true, true, true, false, false, false]);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(c.keys.get("findland:spend:test-service:2026-12-04"), 5, "refused calls are not sent to the counter");
  day = new Date("2026-12-05T10:00:00Z");
  assert.equal(gate.allow(), true);
});

test("the cap is shared: a server instance that starts late learns what the others already used", async () => {
  resetSpendGates();
  const shared: Counter = { incr: async () => 999 };
  const gate = spendGate("test-shared", 100, () => shared, () => now);
  assert.equal(gate.allow(), true);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(gate.allow(), false);
});

test("counter down: the service still works and is counted in memory", () => {
  resetSpendGates();
  const down: Counter = { incr: async () => Promise.reject(new Error("store down")) };
  const gate = spendGate("test-down", 3, () => down, () => now);
  assert.deepEqual([gate.allow(), gate.allow(), gate.allow(), gate.allow()], [true, true, true, false]);
});

test("the Keenable gate asks the daily cap before every request", () => {
  const gate = readFileSync("src/keenable/limit.ts", "utf8");
  assert.match(gate, /spendGate\("keenable", KEENABLE_PER_DAY/);
  assert.match(gate, /if \(!\(await daily\.take\(\)\)\) return Response\.json\(/);
});

test("a paid call with the shared store: counted before it is sent, refused when the store does not answer", async () => {
  resetSpendGates();
  const store = new Map<string, number>();
  const up: Counter = { incr: async (k) => (store.set(k, (store.get(k) ?? 0) + 1), store.get(k)!) };
  const one = spendGate("test-shared", 2, () => up, () => now, () => true);
  assert.deepEqual([await one.take(), await one.take(), await one.take()], [true, true, false]);
  resetSpendGates();
  const down: Counter = { incr: async () => Promise.reject(new Error("store down")) };
  assert.equal(await spendGate("test-shared-down", 5, () => down, () => now, () => true).take(), false, "fail closed");
  resetSpendGates();
  assert.equal(await spendGate("test-local", 5, () => down, () => now, () => false).take(), true, "no shared store: memory decides");
});

test("Keenable: every server instance takes its turn from one count a second, and a down store refuses", async () => {
  const store = new Map<string, number>();
  const shared: Counter = { incr: async (k) => (store.set(k, (store.get(k) ?? 0) + 1), store.get(k)!) };
  let clock = 1_000_000;
  // Every waiter sleeps to the same next second: the clock moves to the latest target, not by the sum of the waits.
  const tick = async (ms: number) => {
    const target = clock + ms;
    await Promise.resolve();
    clock = Math.max(clock, target);
  };
  const turns: number[] = [];
  // Two instances, 12 requests each, all at once: at most 10 a second in all.
  await Promise.all(
    Array.from({ length: 24 }, async () => {
      await sharedTurn(shared, 10, () => clock, tick);
      turns.push(Math.floor(clock / 1000));
    }),
  );
  const perSecond = new Map<number, number>();
  for (const s of turns) perSecond.set(s, (perSecond.get(s) ?? 0) + 1);
  assert.ok([...perSecond.values()].every((n) => n <= 10), JSON.stringify([...perSecond]));
  const down: Counter = { incr: async () => Promise.reject(new Error("store down")) };
  await assert.rejects(sharedTurn(down, 10, () => clock, tick), StoreDown);
  const full: Counter = { incr: async () => 99 };
  await assert.rejects(sharedTurn(full, 10, () => clock, tick), TooBusy);
});
