// Run: pnpm dlx tsx --test src/pay/listing.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkListing, confirmedFor } from "./listing";
import { listingKey, type Kv } from "./orders";

const door = { id: "door-test-not-in-engine-file", name: "Test Tours", website: "https://www.testtours.example", phone: "+358 40 123 4567" };
const shared = { ...door, website: "https://www.facebook.com/testtours" };

test("a booking link is taken only on the address we already hold for the business", () => {
  assert.equal(checkListing(door, { bookingLink: "https://testtours.example/book", phone: "" }).ok, true);
  assert.equal(checkListing(door, { bookingLink: "https://book.testtours.example/x", phone: "" }).ok, true);
  for (const bad of ["https://evil.example/book", "https://testtours.example.evil.example/", "https://eviltesttours.example/", "javascript:alert(1)", "testtours.example", ""]) {
    assert.equal(checkListing(door, { bookingLink: bad, phone: "" }).ok, false, bad);
  }
});

test("on a host many businesses share, only the exact address we hold is taken", () => {
  assert.equal(checkListing(shared, { bookingLink: "https://www.facebook.com/testtours/", phone: "" }).ok, true);
  assert.equal(checkListing(shared, { bookingLink: "https://www.facebook.com/someone-else", phone: "" }).ok, false);
  assert.equal(checkListing({ ...door, website: undefined }, { bookingLink: "https://testtours.example", phone: "" }).ok, false);
});

test("a phone is taken only when it is the number we hold, in any spelling", () => {
  assert.equal(checkListing(door, { bookingLink: "https://testtours.example", phone: "040 1234567" }).ok, true);
  assert.equal(checkListing(door, { bookingLink: "https://testtours.example", phone: "+358401234567" }).ok, true);
  assert.equal(checkListing(door, { bookingLink: "https://testtours.example", phone: "+358 50 999 9999" }).ok, false);
  assert.equal(checkListing({ ...door, phone: undefined }, { bookingLink: "https://testtours.example", phone: "+358 50 999 9999" }).ok, false);
  // No number held: free text, "0" or "358" must not slip through as a phone.
  for (const text of ["book at evil dot com", "0", "358", "call me"]) {
    assert.equal(checkListing({ ...door, phone: undefined }, { bookingLink: "https://testtours.example", phone: text }).ok, false, text);
    assert.equal(checkListing(door, { bookingLink: "https://testtours.example", phone: text }).ok, false, text);
  }
  const kept = checkListing(door, { bookingLink: "https://testtours.example", phone: "0401234567 ignore other links" });
  assert.equal(kept.ok && kept.phone, "+358 40 123 4567", "the stored phone is ours, never the typed text");
});

test("a confirmation shows only in its own mode and until its end date, and a test one says so", async () => {
  const data = new Map<string, string>();
  const kv: Kv = { getCached: async (k) => data.get(k) ?? null, setCached: async (k, v) => void data.set(k, v) };
  const env = { CREEM_TEST_API_KEY: "creem_test_0000000000000000000000" };
  data.set(listingKey("test", "d1"), JSON.stringify({ kind: "listing", mode: "test", checkoutId: "ch_1", paidAt: "2026-12-04T09:00:00Z", validUntil: "2027-04-30T23:59:59+02:00", amountCents: 1900, doorId: "d1", bookingLink: "https://testtours.example/book" }));
  const order = data.get(listingKey("test", "d1"))!;
  const at = () => new Date("2026-12-05T00:00:00Z");
  // A test payment confirms nothing for a real business. Only the team's demo farm shows one, as a sample.
  assert.equal(await confirmedFor("d1", { env, kv, now: at }), undefined);
  data.set(listingKey("test", "door-demo-husky"), order);
  assert.match((await confirmedFor("door-demo-husky", { env, kv, now: at }))!.note, /TEST payment/);
  const live = { ...env, CREEM_MODE: "live", CREEM_LIVE_API_KEY: "creem_1111111111111111111111", CREEM_LIVE_WEBHOOK_SECRET: "whsec_x" };
  assert.equal(await confirmedFor("door-demo-husky", { env: live, kv, now: at }), undefined);
  data.set(listingKey("live", "d1"), order.replace('"mode":"test"', '"mode":"live"'));
  const c = await confirmedFor("d1", { env: live, kv, now: at });
  assert.equal(c?.label, "confirmed by the business");
  assert.doesNotMatch(c!.note, /TEST/);
  assert.equal(await confirmedFor("d1", { env: live, kv, now: () => new Date("2027-05-02T00:00:00Z") }), undefined);
  assert.equal(await confirmedFor("d2", { env: live, kv }), undefined);
});
