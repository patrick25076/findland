// Run: pnpm dlx tsx --test src/pay/mode.test.ts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { payCreem } from "./creem";
import { creemMode, creemTarget, webhookSecrets, type Env } from "./mode";
import { fulfilCheckout, type Kv } from "./orders";
import { routeCreemWebhook } from "./webhook";

// Made-up values, shaped like the real ones.
const TEST: Env = { CREEM_TEST_API_KEY: "creem_test_0000000000000000000000", CREEM_WEBHOOK_SECRET: "whsec_test_secret" };
const LIVE: Env = { ...TEST, CREEM_MODE: "live", CREEM_LIVE_API_KEY: "creem_1111111111111111111111", CREEM_LIVE_WEBHOOK_SECRET: "whsec_live_secret" };

function recorder(answer: unknown = { ok: true }) {
  const calls: { url: string; key: string }[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), key: String((init?.headers as Record<string, string>)["x-api-key"]) });
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as typeof fetch;
  return { calls, fetcher };
}

function memoryKv(): Kv & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getCached: async (k) => data.get(k) ?? null, setCached: async (k, v) => void data.set(k, v) };
}

const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("hex");

test("test mode is the default, and every missing live variable keeps it in test mode", () => {
  assert.equal(creemMode({}), "test");
  assert.equal(creemMode(TEST), "test");
  assert.equal(creemMode(LIVE), "live");
  for (const name of ["CREEM_MODE", "CREEM_LIVE_API_KEY", "CREEM_LIVE_WEBHOOK_SECRET"]) {
    assert.equal(creemMode({ ...LIVE, [name]: undefined }), "test", `${name} missing`);
    assert.equal(creemMode({ ...LIVE, [name]: "  " }), "test", `${name} blank`);
  }
  assert.equal(creemMode({ ...LIVE, CREEM_MODE: "test" }), "test");
  assert.equal(creemMode({ ...LIVE, CREEM_LIVE_API_KEY: TEST.CREEM_TEST_API_KEY }), "test", "a test key in the live slot");
});

test("with no live variables no call can reach the live API", async () => {
  const partial: Env[] = [
    TEST,
    { ...TEST, CREEM_MODE: "live" },
    { ...TEST, CREEM_MODE: "live", CREEM_LIVE_API_KEY: LIVE.CREEM_LIVE_API_KEY },
    { ...TEST, CREEM_MODE: "live", CREEM_LIVE_WEBHOOK_SECRET: "whsec_live_secret" },
    { ...TEST, CREEM_LIVE_API_KEY: LIVE.CREEM_LIVE_API_KEY, CREEM_LIVE_WEBHOOK_SECRET: "whsec_live_secret" },
  ];
  for (const env of partial) {
    const { calls, fetcher } = recorder();
    await payCreem("POST", "/v1/checkouts", {}, { env, fetcher });
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.startsWith("https://test-api.creem.io/"), calls[0].url);
    assert.equal(calls[0].key, TEST.CREEM_TEST_API_KEY);
  }
});

test("with no key at all nothing is sent anywhere", async () => {
  const { calls, fetcher } = recorder();
  await assert.rejects(payCreem("GET", "/v1/products/search", undefined, { env: {}, fetcher }));
  await assert.rejects(payCreem("GET", "/v1/products/search", undefined, { env: { CREEM_MODE: "live" }, fetcher }));
  await assert.rejects(payCreem("GET", "/v1/products/search", undefined, { env: { CREEM_TEST_API_KEY: "creem_2222" }, fetcher }), /not a test key/);
  assert.equal(calls.length, 0);
});

test("live mode uses the live address with the live key, and only then", async () => {
  const { calls, fetcher } = recorder();
  await payCreem("GET", "/v1/products/search", undefined, { env: LIVE, fetcher });
  assert.ok(calls[0].url.startsWith("https://api.creem.io/"));
  assert.equal(calls[0].key, LIVE.CREEM_LIVE_API_KEY);
  assert.equal(creemTarget(LIVE).mode, "live");
});

test("the webhook checks the signature with the secret of the mode it runs in", async () => {
  const body = JSON.stringify({ id: "evt_1", eventType: "checkout.completed", object: { id: "ch_abc123" } });
  const paid: string[] = [];
  const deps = (env: Env) => ({ env, wallet: async () => ({ status: 200, text: "wallet" }), paid: async (id: string, mode: string) => void paid.push(`${mode}:${id}`) });

  assert.deepEqual(webhookSecrets({}), []);
  assert.equal((await routeCreemWebhook(body, sign(body, "x"), deps({}))).status, 503);
  assert.equal((await routeCreemWebhook(body, null, deps(TEST))).status, 401);
  assert.equal((await routeCreemWebhook(body, sign(body, "wrong"), deps(TEST))).status, 401);
  // Test site: the live secret is not even looked at.
  assert.equal((await routeCreemWebhook(body, sign(body, "whsec_live_secret"), deps({ ...TEST, CREEM_LIVE_WEBHOOK_SECRET: "whsec_live_secret" }))).status, 401);
  assert.equal(paid.length, 0);

  assert.equal((await routeCreemWebhook(body, sign(body, "whsec_test_secret"), deps(TEST))).status, 200);
  assert.deepEqual(paid, ["test:ch_abc123"]);

  assert.equal((await routeCreemWebhook(body, sign(body, "whsec_live_secret"), deps(LIVE))).status, 200);
  assert.deepEqual(paid, ["test:ch_abc123", "live:ch_abc123"]);

  // Live site, event signed with the test secret: accepted as a test event, and no sale is fulfilled.
  const r = await routeCreemWebhook(body, sign(body, "whsec_test_secret"), deps(LIVE));
  assert.equal(r.status, 200);
  assert.match(r.text, /ignored/);
  assert.equal(paid.length, 2);
});

test("the demo wallet's credit events still pass, on a test site and on a live site", async () => {
  const body = JSON.stringify({ id: "evt_2", eventType: "credits.granted", object: {} });
  for (const env of [TEST, LIVE]) {
    const r = await routeCreemWebhook(body, sign(body, "whsec_test_secret"), {
      env,
      wallet: async (_b, _s, secret) => ({ status: 200, text: `wallet ${secret}` }),
      paid: async () => assert.fail("not a sale"),
    });
    assert.equal(r.text, "wallet whsec_test_secret");
  }
});

test("an order exists only when CREEM says paid, once, and a test pass does not exist in live mode", async () => {
  const kv = memoryKv();
  const paidCheckout = { id: "ch_paid_1", status: "completed", mode: "test", metadata: { product: "pass" }, order: { status: "paid", amount: 500 }, customer: { email: "buyer@example.com" } };
  const open = recorder({ ...paidCheckout, status: "pending", order: null });
  assert.equal(await fulfilCheckout("ch_paid_1", { env: TEST, kv, fetcher: open.fetcher }), null);
  assert.equal(kv.data.size, 0);

  const done = recorder(paidCheckout);
  const first = await fulfilCheckout("ch_paid_1", { env: TEST, kv, fetcher: done.fetcher });
  const again = await fulfilCheckout("ch_paid_1", { env: TEST, kv, fetcher: done.fetcher });
  assert.match(first!.code!, /^FL-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.deepEqual(again, first);
  assert.equal(done.calls.length, 1, "the second call is answered from the store");
  assert.equal(first!.auroraEmail, undefined, "no tick, no email kept");
  assert.ok(![...kv.data.values()].some((v) => v.includes("buyer@example.com")));

  // A real payment: CREEM names its live mode "prod".
  const prod = recorder({ ...paidCheckout, id: "ch_live_1", mode: "prod" });
  const real = await fulfilCheckout("ch_live_1", { env: LIVE, kv, fetcher: prod.fetcher });
  assert.equal(real?.mode, "live");
  assert.match(real!.code!, /^FL-/);
  assert.equal(await fulfilCheckout("ch_live_2", { env: TEST, kv, fetcher: recorder({ ...paidCheckout, id: "ch_live_2", mode: "prod" }).fetcher }), null);

  // The same checkout id asked on a live site: CREEM live is asked, says it is a test checkout, nothing is given.
  const live = recorder(paidCheckout);
  assert.equal(await fulfilCheckout("ch_paid_1", { env: LIVE, kv, fetcher: live.fetcher }), null);
  assert.ok(live.calls[0].url.startsWith("https://api.creem.io/"));
});
