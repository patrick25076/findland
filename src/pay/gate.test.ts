// Run: pnpm dlx tsx --test src/pay/gate.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { sendAuroraEmails } from "./aurora-email";
import { passGate, passStatus } from "./gate";
import type { Env } from "./mode";
import { listKey, passKey, type Kv, type Order } from "./orders";
import type { Caller, Counter } from "@/safe/limits";

const TEST: Env = { CREEM_TEST_API_KEY: "creem_test_0000000000000000000000" };
const now = () => new Date("2026-12-04T10:00:00Z");
const caller: Caller = { id: "aaaaaaaaaaaaaaaaaaaa", proxy: false };

function memoryKv(): Kv & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getCached: async (k) => data.get(k) ?? null, setCached: async (k, v) => void data.set(k, v) };
}
function counter(): Counter {
  const keys = new Map<string, number>();
  return { incr: async (k) => keys.set(k, (keys.get(k) ?? 0) + 1).get(k)! };
}
const pass = (over: Partial<Order> = {}): Order => ({
  kind: "pass", mode: "test", checkoutId: "ch_1", paidAt: "2026-12-04T09:00:00Z", validUntil: "2027-01-03T09:00:00Z", amountCents: 500, code: "FL-ABCD-2345", ...over,
});

test("gate off (the default): nothing is asked, with or without a pass", async () => {
  const d = { env: TEST, kv: memoryKv(), counter: counter(), now, caller };
  for (let i = 0; i < 10; i++) assert.equal(await passGate("check_availability", undefined, d), null);
  assert.equal(await passGate("price_outlook", undefined, d), null);
});

test("gate on: 3 free checks a day, then a plain answer with the /pass link; a good pass is never stopped", async () => {
  const kv = memoryKv();
  kv.data.set(passKey("test", "FL-ABCD-2345"), JSON.stringify(pass()));
  const d = { env: { ...TEST, PASS_GATE: "on" }, kv, counter: counter(), now, caller };
  for (let i = 0; i < 3; i++) assert.equal(await passGate("check_availability", undefined, d), null);
  const over = await passGate("check_availability", undefined, d);
  assert.equal(over?.passNeeded, true);
  assert.match(over!.message, /https:\/\/findland\.app\/pass /);
  assert.match(over!.message, /5 euros/);
  assert.equal(await passGate("check_availability", "fl-abcd-2345", d), null);
  assert.equal(await passGate("price_outlook", "FL ABCD 2345", d), null);
  assert.equal((await passGate("price_outlook", undefined, d))?.passNeeded, true);
  assert.match((await passGate("price_outlook", "FL-ZZZZ-9999", d))!.message, /not known or has ended/);
  // Another caller still has their own 3.
  assert.equal(await passGate("check_availability", undefined, { ...d, caller: { id: "bbbbbbbbbbbbbbbbbbbb", proxy: false } }), null);
});

test("a pass past its end date, or of the other mode, is not a pass", async () => {
  const kv = memoryKv();
  kv.data.set(passKey("test", "FL-ABCD-2345"), JSON.stringify(pass({ validUntil: "2026-12-01T00:00:00Z" })));
  kv.data.set(passKey("test", "FL-WXYZ-6789"), JSON.stringify(pass({ code: "FL-WXYZ-6789" })));
  assert.equal((await passStatus({ pass: "FL-ABCD-2345" }, { env: TEST, kv, now })).valid, false);
  assert.equal((await passStatus({ pass: "FL-WXYZ-6789" }, { env: TEST, kv, now })).valid, true);
  const live: Env = { ...TEST, CREEM_MODE: "live", CREEM_LIVE_API_KEY: "creem_1111111111111111111111", CREEM_LIVE_WEBHOOK_SECRET: "whsec_x" };
  assert.equal((await passStatus({ pass: "FL-WXYZ-6789" }, { env: live, kv, now })).valid, false);
});

test("the northern lights email: off by default, and when on only to a buyer who ticked the box, once a night, on a good night", async () => {
  const kv = memoryKv();
  kv.data.set(listKey("test", "pass"), JSON.stringify(["FL-ABCD-2345", "FL-WXYZ-6789"]));
  kv.data.set(passKey("test", "FL-ABCD-2345"), JSON.stringify(pass({ auroraEmail: "buyer@example.com" })));
  kv.data.set(passKey("test", "FL-WXYZ-6789"), JSON.stringify(pass({ code: "FL-WXYZ-6789" })));
  const sent: { to: string[]; text: string }[] = [];
  const fetcher = (async (_url: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  const night = (chance: string) => async () => ({ place: "Rovaniemi", night: { label: "Tonight", chance, chanceLine: "Kp 5 against 3 needed.", advice: "Go out after 21.", bestHours: { from: "21:00", to: "01:00" } }, sources: ["Activity, NOAA: https://services.swpc.noaa.gov/x (read 2026-12-04T09:55Z)"] });
  const on: Env = { ...TEST, PASS_AURORA_EMAIL: "on", RESEND_API_KEY: "re_x", EMAIL_FROM: "Findland <aurora@findland.app>" };

  assert.equal((await sendAuroraEmails({ env: TEST, kv, fetcher, now, tonight: night("very good") })).on, false);
  assert.equal((await sendAuroraEmails({ env: { ...on, EMAIL_FROM: undefined }, kv, fetcher, now, tonight: night("very good") })).on, false);
  assert.equal((await sendAuroraEmails({ env: on, kv, fetcher, now, tonight: night("fair") })).sent, 0);
  assert.equal(sent.length, 0);

  assert.equal((await sendAuroraEmails({ env: on, kv, fetcher, now, tonight: night("good") })).sent, 1);
  assert.equal((await sendAuroraEmails({ env: on, kv, fetcher, now, tonight: night("good") })).sent, 0, "second run the same night");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["buyer@example.com"]);
  assert.match(sent[0].text, /pass\/stop\?code=FL-ABCD-2345/);
  assert.match(sent[0].text, /swpc\.noaa\.gov/);
});
