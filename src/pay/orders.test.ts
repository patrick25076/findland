import assert from "node:assert/strict";
import { test } from "node:test";
import { listKey, orderKey, fulfilCheckout, type Kv } from "@/pay/orders";
import { sendAuroraEmails } from "@/pay/aurora-email";

const env = { CREEM_TEST_API_KEY: "creem_test_sample_key_for_tests" };
const paid = (id: string) => ({
  id,
  status: "completed",
  mode: "test",
  metadata: { product: "pass" },
  order: { status: "paid", amount_paid: 1900 },
  customer: { email: "traveller@example.com" },
  custom_fields: [{ key: "auroraEmail", checkbox: { value: true } }],
});
const creem = (id: string): typeof fetch => (async () => Response.json(paid(id))) as unknown as typeof fetch;

function store(failOnce?: string): Kv & { map: Map<string, string> } {
  const map = new Map<string, string>();
  let failed = false;
  return {
    map,
    getCached: async (k) => map.get(k) ?? null,
    setCached: async (k, v) => {
      if (failOnce && k === failOnce && !failed) {
        failed = true;
        throw new Error("store hiccup");
      }
      map.set(k, v);
    },
  };
}

test("a pass order whose index write failed is put in the index by the retry, not skipped", async () => {
  const id = "ch_retry_123456";
  const kv = store(listKey("test", "pass"));
  await assert.rejects(fulfilCheckout(id, { env, kv, fetcher: creem(id) }), /store hiccup/);
  const order = await fulfilCheckout(id, { env, kv, fetcher: creem(id) });
  assert.ok(order?.code);
  assert.deepEqual(JSON.parse(kv.map.get(listKey("test", "pass"))!), [order.code], "the paid pass is in the index");
  assert.ok(kv.map.get(orderKey("test", id)), "the order record is written last");
});

test("an order kept from before is added to the index when it is asked again", async () => {
  const id = "ch_kept_1234567";
  const kv = store();
  const order = await fulfilCheckout(id, { env, kv, fetcher: creem(id) });
  kv.map.delete(listKey("test", "pass")); // an index that lost it
  await fulfilCheckout(id, { env, kv, fetcher: creem(id) });
  assert.deepEqual(JSON.parse(kv.map.get(listKey("test", "pass"))!), [order!.code]);
});

test("a failed aurora email is not marked sent, so the next run sends it; a sent one is not sent again", async () => {
  const id = "ch_aurora_12345";
  const kv = store();
  const order = await fulfilCheckout(id, { env, kv, fetcher: creem(id) });
  const mailEnv = { ...env, PASS_AURORA_EMAIL: "on", RESEND_API_KEY: "re_sample_key_for_tests", EMAIL_FROM: "FindLand <aurora@findland.app>" };
  const night = { label: "Tonight", chance: "good", chanceLine: "Clear sky.", advice: "Look north." };
  const tonight = async () => ({ place: "Rovaniemi", night, sources: [] });
  const now = () => new Date("2026-12-05T18:00:00Z");
  const asked: string[] = [];
  const resend = (status: number): typeof fetch =>
    (async (_u: unknown, init?: RequestInit) => (asked.push(String((init?.headers as Record<string, string>)["idempotency-key"])), new Response("{}", { status }))) as unknown as typeof fetch;

  const first = await sendAuroraEmails({ env: mailEnv, kv, fetcher: resend(500), now, tonight });
  assert.equal(first.sent, 0);
  assert.equal(first.failed, 1);
  const second = await sendAuroraEmails({ env: mailEnv, kv, fetcher: resend(200), now, tonight });
  assert.equal(second.sent, 1, "the failed email is sent on the next run");
  const third = await sendAuroraEmails({ env: mailEnv, kv, fetcher: resend(200), now, tonight });
  assert.equal(third.sent, 0, "one email a night");
  assert.equal(new Set(asked).size, 1, "every try of that night carries the same idempotency key");
  assert.ok(order?.code);
});
