// Run: pnpm dlx tsx --test src/safe/safe.test.ts
// The public connector is safe for strangers: a real business is never contacted, and the team's demo
// businesses are called only while "stage calls" is on, on OWNER_TEST_PHONE only.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import { cancelBooking, getBooking, getDoor, requestBooking, type ToolServices } from "@/app/api/mcp/tools";
import { auroraDoor } from "@/demo-aurora/door";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import type { FindCache } from "@/find/fast-find";
import { createRoutedChannel } from "@/owner-channel/router/routed-channel";
import { gated } from "./gate";
import { STAGE_CALLS_MINUTES, setStageCalls, stageCallsOn, stageCallsUntil } from "./stage-calls";

const TEAM_PHONE = "+40 700 000 001";
const REAL_PHONE = "+358 40 765 4321";
const REAL_EMAIL = "varaukset@arctic-real-tours.example";
const site = "https://arctic-real-tours.example";
const readAt = "2026-12-03T08:00:00.000Z";
const fact = (about: string, value: string, path: string) => ({ about, value, sourceUrl: `${site}${path}`, readAt });

const real = (extra: Partial<Door> = {}): Door => ({
  id: "door-arctic-real-tours-example",
  name: "Arctic Real Tours",
  town: "Rovaniemi",
  website: site,
  offers: [{ name: "Northern lights tour", price: "€95" }, { name: "Snowshoe walk" }],
  phone: REAL_PHONE,
  email: REAL_EMAIL,
  bookingMethod: "online",
  status: "unclaimed",
  facts: [
    fact("phone", REAL_PHONE, "/contact"),
    fact("email", REAL_EMAIL, "/contact"),
    fact("offer", "Northern lights tour", "/tours"),
    fact("bookingMethod", "online: Book now", "/book"),
  ],
  ...extra,
});

const env = { ...process.env };
beforeEach(() => {
  delete process.env.OUTREACH_MODE;
  delete process.env.DEMO_ALL_CALLS;
  process.env.OWNER_TEST_PHONE = TEAM_PHONE;
  process.env.USE_REAL_VOICE = "1";
});
afterEach(() => {
  process.env = { ...env };
});

function memoryCache(): FindCache & { kept: Map<string, { value: string; seconds: number }> } {
  const kept = new Map<string, { value: string; seconds: number }>();
  return {
    kept,
    getCached: async (k) => kept.get(k)?.value ?? null,
    setCached: async (k, value, seconds) => void kept.set(k, { value, seconds }),
  };
}

// Channels built the way src/services/index.ts builds them: the call and the form behind the hard block.
function setup(door: Door) {
  const store = new FakeStore();
  const cache = memoryCache();
  const seen: { way: string; door: Door; booking: Booking }[] = [];
  const spy = (way: "link" | "call" | "form"): OwnerChannel => ({
    async send(d, b) {
      seen.push({ way, door: d, booking: b });
      return { ref: `${way}-ref`, way };
    },
  });
  const stageOn = () => stageCallsOn(cache);
  const channel = createRoutedChannel({
    store,
    link: spy("link"),
    call: gated("call", spy("call"), stageOn),
    form: gated("form", spy("form"), stageOn),
  });
  const s: ToolServices = { store, wallet: new FakeWallet(30), channel, reader: new FakeAnswerReader(), doorBuilder: new FakeDoorBuilder(), cache };
  return { s, store, cache, seen, channel, ready: store.saveDoor(door) };
}

const ask = (door: Door, extra: object = {}) => ({
  doorId: door.id,
  what: "Northern lights tour",
  when: "2026-12-05T21:00:00+02:00",
  partySize: 2,
  guestName: "Anna",
  ...extra,
});

test("a public request for a real business: no channel is called, the answer is a plan with sources", async () => {
  for (const mode of [undefined, "live"]) {
    if (mode) process.env.OUTREACH_MODE = mode;
    const door = real();
    const { s, seen, store, ready } = setup(door);
    await ready;
    const plan = await requestBooking(ask(door), s);
    assert.equal(seen.length, 0, "no call, no form, no confirm link");
    assert.equal((await store.listBookings()).length, 0, "the booking flow was never reached");
    assert.equal(plan.status, "handoff");
    assert.ok("contacted" in plan && plan.contacted === false);
    assert.ok("howTheyBook" in plan);
    assert.deepEqual(plan.howTheyBook, { method: "online", evidence: "Book now", source: `${site}/book`, readAt });
    assert.equal(plan.bookingLink?.url, `${site}/book`);
    assert.deepEqual(plan.phone, { value: REAL_PHONE, source: `${site}/contact`, readAt });
    assert.deepEqual(plan.email, { value: REAL_EMAIL, source: `${site}/contact`, readAt });
    assert.equal(plan.price.known, true);
    assert.deepEqual(plan.price.items[0], { offer: "Northern lights tour", price: "€95", source: `${site}/tours`, readAt });
    assert.match(plan.nextStep, /^Open https:\/\/arctic-real-tours\.example\/book and book/);
    assert.match(plan.availability, /check_availability/);

    // Nothing in the answer says the business was contacted, asked, called or sent anything.
    const text = JSON.stringify(plan);
    assert.doesNotMatch(text, /sent_to_owner|the owner (has|is|was)|was sent to|we (called|asked|contacted)|answered by/i);
    assert.match(plan.notice, /has not contacted Arctic Real Tours/);

    // get_booking returns the same plan, and cancel says there is nothing to cancel.
    assert.deepEqual(await getBooking({ bookingId: plan.bookingId }, s), plan);
    const cancelled = await cancelBooking({ bookingId: plan.bookingId }, s);
    assert.match(("notice" in cancelled && cancelled.notice) || "", /^Nothing to cancel/);
    assert.equal(seen.length, 0);
  }
});

test("a plan says so when the data is thin: no method, no price, no link", async () => {
  const door = real({ bookingMethod: "unknown", offers: [{ name: "Snowshoe walk" }], email: undefined, facts: [fact("phone", REAL_PHONE, "/contact")] });
  const { s, seen, ready } = setup(door);
  await ready;
  const plan = await requestBooking(ask(door), s);
  assert.equal(plan.status, "handoff");
  assert.ok("howTheyBook" in plan);
  assert.equal(plan.howTheyBook.thin, "Their pages do not say how they take bookings.");
  assert.equal(plan.bookingLink, undefined);
  assert.equal(plan.price.known, false);
  assert.match(plan.price.note, /Do not guess/);
  assert.match(plan.nextStep, /^Call Arctic Real Tours on \+358 40 765 4321/);
  assert.equal(seen.length, 0);
});

test("the same idempotency key returns the same plan", async () => {
  const door = real();
  const { s, ready } = setup(door);
  await ready;
  const a = await requestBooking(ask(door, { idempotencyKey: "k1" }), s);
  const b = await requestBooking(ask(door, { idempotencyKey: "k1" }), s);
  const c = await requestBooking(ask(door, { idempotencyKey: "k2" }), s);
  assert.deepEqual(a, b);
  assert.ok("bookingId" in a && "bookingId" in c && a.bookingId !== c.bookingId);
});

test("a demo business with stage calls off: no call, a friendly answer", async () => {
  const door = auroraDoor();
  const { s, seen, store, ready } = setup(door);
  await ready;
  assert.equal(await stageCallsOn(s.cache), false, "off by default");
  const out = await requestBooking(ask(door), s);
  assert.equal(seen.length, 0);
  assert.equal((await store.listBookings()).length, 0);
  assert.equal(out.status, "refused");
  assert.equal("error" in out, false);
  assert.match(("reason" in out && out.reason) || "", /demo business of the Findland team.*answers by phone during live demos only/);
  const card = await getDoor({ doorId: door.id }, s);
  assert.ok(!("error" in card));
  assert.equal(card.canBook, false);
  assert.match(card.whyNot ?? "", /answers by phone during live demos only/);
});

test("a demo business with stage calls on: the call goes to OWNER_TEST_PHONE only", async () => {
  const door = auroraDoor();
  const { s, seen, ready } = setup(door);
  await ready;
  await setStageCalls(true, s.cache);
  const card = await getDoor({ doorId: door.id }, s);
  assert.ok(!("error" in card));
  assert.equal(card.canBook, true);
  const out = await requestBooking(ask(door), s);
  assert.equal(out.status, "sent_to_owner");
  assert.deepEqual(seen.map((x) => x.way), ["call"]);
  assert.equal(seen[0].door.phone, TEAM_PHONE);
  assert.equal(seen[0].door.ownerContact, undefined);

  // Switched off again: the next request starts nothing.
  await setStageCalls(false, s.cache);
  const again = await requestBooking(ask(door, { when: "2026-12-06T21:00:00+02:00" }), s);
  assert.equal(again.status, "refused");
  assert.equal(seen.length, 1);
});

test("stage calls turn themselves off 30 minutes after they were switched on", async () => {
  const cache = memoryCache();
  const t0 = Date.parse("2026-12-04T18:00:00Z");
  await setStageCalls(true, cache, t0);
  assert.equal(cache.kept.get("stage-calls")?.seconds, STAGE_CALLS_MINUTES * 60, "the store drops the key after 30 minutes");
  assert.equal(await stageCallsUntil(cache, t0 + 29 * 60_000), "2026-12-04T18:30:00.000Z");
  assert.equal(await stageCallsOn(cache, t0 + 30 * 60_000 + 1), false, "also off when the key outlives its time");
  await setStageCalls(true, cache, t0 + 20 * 60_000);
  assert.equal(await stageCallsUntil(cache, t0 + 31 * 60_000), "2026-12-04T18:50:00.000Z", "a second press gives 30 minutes from that press");
  const down: FindCache = { getCached: async () => Promise.reject(new Error("store down")), setCached: async () => {} };
  assert.equal(await stageCallsOn(down), false, "store down: off");
});

test("the hard block: a real business never reaches a call or a form, also from the booking flow in live mode", async () => {
  process.env.OUTREACH_MODE = "live";
  const booking = { id: "b1" } as Booking;
  for (const door of [real({ bookingMethod: "phone" }), real({ phone: undefined, email: undefined, bookingMethod: "form" })]) {
    const { channel, seen, cache } = setup(door);
    await setStageCalls(true, cache);
    await channel.send(door, booking);
    assert.deepEqual(seen.map((x) => x.way), ["link"], "only the confirm page on findland.app, which sends nothing");
  }
});
