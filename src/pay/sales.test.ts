// Run: pnpm dlx tsx --test src/pay/sales.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Env } from "./mode";
import { SINCE, readSales } from "./sales";

const TEST: Env = { CREEM_TEST_API_KEY: "creem_test_0000000000000000000000" };
const LIVE: Env = { ...TEST, CREEM_MODE: "live", CREEM_LIVE_API_KEY: "creem_1111111111111111111111", CREEM_LIVE_WEBHOOK_SECRET: "whsec_x", TEAM_EMAILS: "Me@Team.fi, other@team.fi" };

const at = Date.parse("2026-12-04T09:00:00Z");
function creemStub() {
  const urls: string[] = [];
  const fetcher = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    urls.push(String(input));
    let data: unknown = {};
    if (url.pathname === "/v1/products/search") data = { items: [{ id: "prod_pass", name: "Findland Pass" }, { id: "prod_list", name: "Claimed listing" }] };
    if (url.pathname === "/v1/transactions/search")
      data =
        url.searchParams.get("product_id") === "prod_pass"
          ? {
              items: [
                { id: "tran_1", status: "paid", amount: 500, amount_paid: 500, currency: "EUR", customer: "cust_real", created_at: at },
                { id: "tran_2", status: "paid", amount: 500, amount_paid: 500, currency: "EUR", customer: "cust_team", created_at: at + 1000 },
                { id: "tran_3", status: "paid", amount: 500, currency: "EUR", customer: "cust_real", created_at: Date.parse(SINCE) - 1000 },
                { id: "tran_4", status: "paid", amount: 500, currency: "EUR", customer: null, created_at: at },
              ],
            }
          : { items: [{ id: "tran_5", status: "paid", amount: 1900, amount_paid: 1900, currency: "EUR", customer: "cust_real", created_at: at + 5000 }] };
    if (url.pathname === "/v1/customers") data = { email: url.searchParams.get("customer_id") === "cust_team" ? "me@team.fi" : "Someone@Example.com" };
    return new Response(JSON.stringify(data), { status: 200 });
  }) as typeof fetch;
  return { urls, fetcher };
}

test("test mode: an honest zero, and CREEM is not even asked", async () => {
  const { urls, fetcher } = creemStub();
  const s = await readSales({ env: TEST, fetcher });
  assert.deepEqual([s.mode, s.orders, s.rows.length, s.counted], ["test", 0, 0, true]);
  assert.equal(urls.length, 0);
});

test("live mode: counts paid orders after 08:20 from CREEM, leaves the team out, shows no buyer", async () => {
  const { urls, fetcher } = creemStub();
  const s = await readSales({ env: LIVE, fetcher });
  assert.ok(urls.every((u) => u.startsWith("https://api.creem.io/")));
  assert.ok(urls.some((u) => u.includes("status=paid") && u.includes(encodeURIComponent(SINCE))));
  assert.equal(s.orders, 2);
  assert.deepEqual(s.totals, [{ currency: "EUR", cents: 2400 }]);
  assert.equal(s.leftOut, 2, "the team's payment and the one with no buyer");
  assert.deepEqual(s.rows.map((r) => r.product), ["Claimed listing", "Findland Pass"]);
  assert.ok(!JSON.stringify(s).toLowerCase().includes("example.com"));
  assert.ok(!JSON.stringify(s).includes("cust_"));
});

test("the test preview reads the test store and never counts", async () => {
  const { urls, fetcher } = creemStub();
  const s = await readSales({ env: TEST, fetcher, includeTest: true });
  assert.equal(s.counted, false);
  assert.ok(urls.every((u) => u.startsWith("https://test-api.creem.io/")));
});
