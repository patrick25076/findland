// Run: pnpm dlx tsx --test src/safety/pay-guards.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Counter } from "@/safe/limits";
import { CODE_TRIES_PER_HOUR, addressOf, keptFor, tooManyCodeTries } from "./pay-guards";

function counter(): Counter {
  const keys = new Map<string, number>();
  return {
    async incr(key) {
      keys.set(key, (keys.get(key) ?? 0) + 1);
      return keys.get(key)!;
    },
  };
}
const from = (ip: string, agent = "x") => new Headers({ "x-forwarded-for": ip, "user-agent": agent });

test("the address hash ignores the client name and never holds the raw address", () => {
  assert.equal(addressOf(from("203.0.113.7", "a")), addressOf(from("203.0.113.7", "b")));
  assert.notEqual(addressOf(from("203.0.113.7")), addressOf(from("203.0.113.8")));
  assert.ok(!addressOf(from("203.0.113.7")).includes("203"));
});

test("one address tries 20 pass codes an hour, whatever client name it sends, then waits", async () => {
  const c = counter();
  const t = Date.parse("2026-12-04T10:10:00Z");
  for (let i = 0; i < CODE_TRIES_PER_HOUR; i++) assert.equal(await tooManyCodeTries(from("203.0.113.7", `bot-${i}`), c, t), false);
  assert.equal(await tooManyCodeTries(from("203.0.113.7", "another"), c, t), true);
  assert.equal(await tooManyCodeTries(from("203.0.113.9"), c, t), false, "another address is not touched");
  assert.equal(await tooManyCodeTries(from("203.0.113.7"), c, t + 3_600_000), false, "the next hour starts again");
});

test("counter down: no code is tried", async () => {
  const down: Counter = { incr: async () => Promise.reject(new Error("down")) };
  assert.equal(await tooManyCodeTries(from("203.0.113.7"), down), true);
});

test("a kept read calls the outside service once per window, also for loads at the same moment", async () => {
  let reads = 0;
  let t = 1_000_000;
  const sales = keptFor(45, async () => ++reads, () => t);
  assert.deepEqual(await Promise.all([sales(), sales(), sales()]), [1, 1, 1]);
  t += 44_000;
  assert.equal(await sales(), 1);
  t += 2_000;
  assert.equal(await sales(), 2);
  assert.equal(reads, 2);
});

test("a failed read is not kept", async () => {
  let n = 0;
  const read = keptFor(45, async () => {
    if (++n === 1) throw new Error("creem down");
    return n;
  });
  await assert.rejects(read());
  assert.equal(await read(), 2);
});

test("the pages use the guards", () => {
  assert.match(readFileSync("src/app/pass/stop/route.ts", "utf8"), /tooManyCodeTries\(request\.headers/);
  assert.match(readFileSync("src/pay/buy-limit.ts", "utf8"), /addressOf\(headers/);
  assert.match(readFileSync("src/app/sales/route.ts", "utf8"), /keptFor\(/);
});
