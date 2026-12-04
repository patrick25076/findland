// Run: pnpm dlx tsx --test src/safe/limits.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { inputProblem, isPast } from "./input";
import { BOOKINGS_PER_DAY, PER_MINUTE, STORE_DOWN, callerOf, checkLimit, type Counter } from "./limits";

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
const down: Counter = { incr: async () => Promise.reject(new Error("store down")) };
const headers = (h: Record<string, string>) => new Headers(h);
const now = new Date("2026-12-04T10:00:20Z");

test("the caller is a hash of the IP and the client name, and the raw IP is never in a key", async () => {
  const a = callerOf(headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "user-agent": "ChatGPT" }));
  const b = callerOf(headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "Claude" }));
  const c = callerOf(headers({ "x-forwarded-for": "203.0.113.8", "user-agent": "ChatGPT" }));
  assert.equal(new Set([a.id, b.id, c.id]).size, 3);
  assert.match(a.id, /^[0-9a-f]{20}$/);
  const store = counter();
  await checkLimit(a, "request_booking", store, now);
  for (const key of store.keys.keys()) assert.ok(!key.includes("203.0.113"), key);
});

test("120 tool calls a minute per caller, then a plain answer; another caller is not touched", async () => {
  const store = counter();
  const me = callerOf(headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "ChatGPT" }));
  const other = callerOf(headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "ChatGPT" }));
  for (let i = 0; i < PER_MINUTE; i++) assert.equal(await checkLimit(me, "find_businesses", store, now), null, `call ${i + 1}`);
  const hit = await checkLimit(me, "find_businesses", store, now);
  assert.match(hit?.message ?? "", /^Too many requests: this connector takes 120 tool calls a minute/);
  assert.equal(await checkLimit(other, "find_businesses", store, now), null);
  assert.equal(await checkLimit(me, "find_businesses", store, new Date(now.getTime() + 60_000)), null, "the next minute is open again");
});

test("60 request_booking a day per caller, reads still work after that", async () => {
  const store = counter();
  const me = callerOf(headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "ChatGPT" }));
  for (let i = 0; i < BOOKINGS_PER_DAY; i++) {
    assert.equal(await checkLimit(me, "request_booking", store, new Date(now.getTime() + i * 61_000)), null, `request ${i + 1}`);
  }
  const later = new Date(now.getTime() + (BOOKINGS_PER_DAY + 5) * 61_000);
  const hit = await checkLimit(me, "request_booking", store, later);
  assert.match(hit?.message ?? "", /^Daily limit reached: this connector gives 60 booking plans a day/);
  assert.equal(await checkLimit(me, "get_door", store, later), null);
  assert.equal(await checkLimit(me, "request_booking", store, new Date("2026-12-05T10:00:00Z")), null, "the next day is open again");
});

test("store down: reads go through, a booking request is held (its daily cap cannot be counted)", async () => {
  const me = callerOf(headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "ChatGPT" }));
  assert.equal(await checkLimit(me, "find_businesses", down, now), null);
  assert.equal(await checkLimit(me, "get_booking", down, now), null);
  const held = await checkLimit(me, "request_booking", down, now);
  assert.equal(held?.message, STORE_DOWN);
  assert.equal(held?.retryAfterSeconds, 60);
});

test("our own public server: its users are counted one by one when it passes their id on", async () => {
  const store = counter();
  const proxy = { "x-forwarded-for": "198.51.100.1", "user-agent": "findland-mcp/0.1" };
  const anna = callerOf(headers({ ...proxy, "x-findland-caller": "u_anna_123456" }));
  const ben = callerOf(headers({ ...proxy, "x-findland-caller": "u_ben_1234567" }));
  const plain = callerOf(headers(proxy));
  assert.equal(anna.proxy, true);
  assert.notEqual(anna.forwarded, ben.forwarded);
  for (let i = 0; i < PER_MINUTE; i++) await checkLimit(anna, "get_door", store, now);
  assert.ok(await checkLimit(anna, "get_door", store, now), "Anna is over her minute");
  assert.equal(await checkLimit(ben, "get_door", store, now), null, "Ben is not");
  assert.equal(await checkLimit(plain, "get_door", store, now), null, "without an id the server shares one wide budget");
  // A stranger cannot claim to be the public server's user from another client.
  const fake = callerOf(headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "curl/8", "x-findland-caller": "u_anna_123456" }));
  assert.equal(fake.forwarded, undefined);
});

test("text arguments are capped and dates in the past are refused", () => {
  assert.equal(inputProblem("find_businesses", { query: "husky safari", town: "Rovaniemi" }, now), null);
  assert.match(inputProblem("find_businesses", { query: "x".repeat(301) }, now) ?? "", /"query" is too long: at most 300/);
  assert.match(inputProblem("request_booking", { guestName: "A".repeat(81) }, now) ?? "", /"guestName" is too long: at most 80/);
  assert.match(inputProblem("request_booking", { when: "2026-12-03T11:00" }, now) ?? "", /is in the past. It is now 2026-12-04T12:00 in Finland/);
  assert.equal(inputProblem("request_booking", { when: "2026-12-05T11:00" }, now), null);
  assert.equal(inputProblem("price_history", { date: "2025-12-05" }, now), null, "only tools that plan ahead refuse the past");
  // 10:00:20Z is 12:00 in Finland.
  assert.equal(isPast("2026-12-04T11:59", now), true);
  assert.equal(isPast("2026-12-04T12:01", now), false);
  assert.equal(isPast("2026-12-04T09:59:00Z", now), true);
  assert.equal(isPast("2026-12-04T12:30:00+02:00", now), false);
  assert.equal(isPast("2026-12-04", now), false, "today is not past");
  assert.equal(isPast("2026-12-03", now), true);
});

test("waiting on an answer: get_booking and get_availability never use up a person's minute", async () => {
  const store = counter();
  const proxy = { "x-forwarded-for": "198.51.100.1", "user-agent": "findland-mcp/0.1", "x-findland-caller": "u_anna_123456" };
  const anna = callerOf(headers(proxy));
  for (let i = 0; i < PER_MINUTE + 10; i++) assert.equal(await checkLimit(anna, "get_booking", store, now), null);
  assert.equal(await checkLimit(anna, "find_businesses", store, now), null, "her minute is still open");
});
