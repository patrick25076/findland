// Run: pnpm dlx tsx --test src/outreach/demo-all-calls.test.ts
// The rule DEMO_ALL_CALLS: in demo mode every booking request for a real business is a phone call to the
// team's test phone. On by default in demo mode, never in live mode. No real number is ever handed to a channel.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { WalletService } from "@/contracts/wallet-service";
import { findBusinesses, getDoor, requestBooking } from "@/app/api/mcp/tools";
import { huskyDoorFixed, withHuskyReach } from "@/demo-husky/farm";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { createBookingFlow } from "@/flow/booking-flow";
import { chooseChannel, foundChannel } from "@/owner-channel/router/choose-channel";
import { createRoutedChannel } from "@/owner-channel/router/routed-channel";
import { demoAllCalls, isDemoCall } from "./mode";
import { canBook } from "./reach";
import { reachWords } from "./words";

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
  offers: [{ name: "Northern lights tour", price: "€95" }],
  phone: REAL_PHONE,
  email: REAL_EMAIL,
  bookingMethod: "phone",
  status: "unclaimed",
  ownerContact: REAL_PHONE,
  facts: [fact("phone", REAL_PHONE, "/contact"), fact("email", REAL_EMAIL, "/contact")],
  ...extra,
});

// Every shape the rule must cover: by phone, by form, email only, its own online booking, nothing found,
// free bookings used up, claimed, paused and switched off.
const SHAPES: Record<string, Door> = {
  phone: real(),
  form: real({ phone: undefined, email: undefined, bookingMethod: "form", facts: [fact("bookingMethod", "form: send a request", "/book")] }),
  "email only": real({ phone: undefined, bookingMethod: "email", facts: [fact("email", REAL_EMAIL, "/contact")] }),
  "online booking": real({ bookingMethod: "online", facts: [fact("bookingMethod", "online: book here", "/book")] }),
  "nothing found": real({ phone: undefined, email: undefined, ownerContact: undefined, bookingMethod: "unknown", facts: [] }),
  "free bookings used": real({ freeBookingsLeft: 0 }),
  claimed: real({ status: "claimed", reachBy: "link" }),
  paused: real({ status: "paused" }),
  off: real({ status: "off" }),
};

const env = { ...process.env };
beforeEach(() => {
  delete process.env.OUTREACH_MODE;
  delete process.env.DEMO_ALL_CALLS;
  process.env.OWNER_TEST_PHONE = TEAM_PHONE;
  process.env.APP_URL = "https://findland.app";
});
afterEach(() => {
  process.env = { ...env };
});

const req = (door: Door, extra: object = {}) => ({
  doorId: door.id,
  what: "Northern lights tour",
  when: "2026-12-04T21:00:00+02:00",
  partySize: 2,
  guestName: "Anna",
  ...extra,
});

// Fails the test when anything touches it: a demo call never reaches CREEM.
const noWallet = new Proxy({} as WalletService, {
  get: (_t, prop) => () => {
    throw new Error(`wallet.${String(prop)} must not be called in demo mode`);
  },
});

function setup(door: Door, wallet: WalletService = noWallet) {
  const store = new FakeStore();
  const seen: { way: string; door: Door; booking: Booking }[] = [];
  const spy = (way: "link" | "call" | "form"): OwnerChannel => ({
    async send(d, b) {
      seen.push({ way, door: d, booking: b });
      return { ref: `${way}-ref`, way };
    },
  });
  const channel = createRoutedChannel({ store, link: spy("link"), call: spy("call"), form: spy("form") });
  const flow = createBookingFlow({ store, wallet, channel, reader: new FakeAnswerReader(), windowMs: 20_000 });
  return { store, flow, seen, channel, ready: store.saveDoor(door) };
}

test("the switch: on by default in demo mode, off by its word, and never on in live mode", () => {
  assert.equal(demoAllCalls(), true);
  for (const v of ["off", "0", "false", "no", " OFF "]) {
    process.env.DEMO_ALL_CALLS = v;
    assert.equal(demoAllCalls(), false, v);
  }
  for (const v of ["on", "1", "true", ""]) {
    process.env.DEMO_ALL_CALLS = v;
    assert.equal(demoAllCalls(), true, v);
  }
  process.env.OUTREACH_MODE = "live";
  for (const v of ["on", "1", "true", "", undefined]) {
    if (v === undefined) delete process.env.DEMO_ALL_CALLS;
    else process.env.DEMO_ALL_CALLS = v;
    assert.equal(demoAllCalls(), false, `live with ${v}`);
    for (const [shape, door] of Object.entries(SHAPES)) {
      assert.equal(isDemoCall(door), false, shape);
      assert.deepEqual(chooseChannel(door), foundChannel(door), `live mode must choose from what was found: ${shape}`);
    }
  }
});

test("demo mode: every real business can be booked and the way is call", () => {
  for (const [shape, door] of Object.entries(SHAPES)) {
    const choice = chooseChannel(door);
    assert.equal(choice.way, "call", shape);
    assert.equal(choice.bookingLink, undefined, shape);
    assert.match(choice.reason, /^demo mode, every request is a call to the Findland team's phone/, shape);
    assert.equal(canBook(door), true, shape);
    // safe1, 4 December: the map no longer says a request is answered by the team. Nothing is sent at all.
    assert.equal(reachWords(door).demo, undefined, shape);
    assert.match(reachWords(door).status, /Findland does not contact it|No booking page, phone or email/, shape);
  }
});

test("demo mode: every request is one call, to the team's phone only, never to a number of the business", async () => {
  for (const [shape, door] of Object.entries(SHAPES)) {
    const { flow, seen, ready } = setup(door);
    await ready;
    const b = await flow.request(req(door));
    assert.equal(b.status, "sent_to_owner", `${shape}: ${b.refusedReason}`);
    assert.equal(b.channel, "call", shape);
    assert.equal(b.demoMode, true, shape);
    assert.equal(seen.length, 1, shape);
    assert.equal(seen[0].way, "call", shape);
    assert.equal(seen[0].door.phone, TEAM_PHONE, shape);
    const handed = JSON.stringify(seen[0].door);
    for (const secret of [REAL_PHONE, REAL_EMAIL, "arctic-real-tours.example", "765 4321"]) {
      assert.equal(handed.includes(secret), false, `${shape}: the call channel was handed ${secret}`);
    }
  }
});

test("demo mode: the free bookings counter never blocks, the sixth and the tenth request still call", async () => {
  const door = real();
  const { flow, seen, store, ready } = setup(door);
  await ready;
  for (let i = 1; i <= 10; i++) {
    const b = await flow.request(req(door, { idempotencyKey: `press-${i}` }));
    assert.equal(b.status, "sent_to_owner", `request ${i}: ${b.refusedReason}`);
    const done = await flow.answer(b.id, { kind: "yes" });
    assert.equal(done.status, "in_window", `confirm ${i}: ${done.refusedReason}`);
    assert.equal(done.paidBy, "free");
  }
  assert.equal(seen.length, 10);
  assert.equal((await store.getDoor(door.id))?.freeBookingsLeft, 0);
});

test("the exception: the farm switched to its own web form goes by form, and the farm on call is a call", async () => {
  const form = withHuskyReach(huskyDoorFixed(), "form");
  assert.equal(isDemoCall(form), false);
  assert.equal(chooseChannel(form).way, "form");
  const { flow, seen, ready } = setup(form, new FakeWallet(30));
  await ready;
  const b = await flow.request(req(form, { when: "2026-12-05T11:00:00+02:00", what: "a two hour husky safari" }));
  assert.equal(b.channel, "form");
  assert.equal(seen[0].way, "form");
  assert.equal(b.demoMode, undefined);
  assert.equal(chooseChannel(huskyDoorFixed()).way, "call");
});

test("our own demo business with an empty wallet is still refused: the refusal on stage keeps working", async () => {
  const farm = huskyDoorFixed();
  const { flow, seen, ready } = setup(farm, new FakeWallet(0));
  await ready;
  const b = await flow.request(req(farm, { when: "2026-12-05T11:00:00+02:00" }));
  assert.equal(b.status, "refused");
  assert.equal(seen.length, 0);
});

// safe1, 4 December: the connector no longer rings the team's phone for a real business. The rule above
// still holds inside the booking flow; the tools answer with a booking plan before the flow is reached.
test("the tools: a real business is never sent to a channel, the answer is a booking plan", async () => {
  process.env.USE_REAL_VOICE = "1";
  for (const [shape, door] of Object.entries(SHAPES)) {
    const { store, channel, ready, seen } = setup(door);
    await ready;
    const cache = { getCached: async () => null, setCached: async () => {} };
    const s = { store, wallet: noWallet, channel, reader: new FakeAnswerReader(), doorBuilder: new FakeDoorBuilder(), cache };
    const card = await getDoor({ doorId: door.id }, s);
    assert.ok(!("error" in card));
    assert.equal(card.canBook, false, shape);
    assert.match(card.whyNot ?? "", /does not contact/, shape);
    assert.equal(card.requestsReachBy, undefined, shape);
    assert.equal(card.bookingPlan?.status, "handoff", shape);
    if (shape === "online booking") assert.ok(card.bookingLink, "the business's own booking link is still shown");

    const found = await findBusinesses({ query: "northern lights tour", town: "Rovaniemi" }, s);
    assert.ok(found.businesses.length > 0);
    for (const row of found.businesses) assert.equal(row.canBook, false, `${shape}: ${row.doorId}`);

    const asked = await requestBooking(req(door), s);
    assert.equal(asked.status, "handoff", shape);
    assert.equal("error" in asked, false, shape);
    assert.match(("notice" in asked && asked.notice) || "", /^NOT BOOKED YET/, shape);
    assert.equal(seen.length, 0, `${shape}: no channel was called`);
  }
});

test("with the switch off, demo mode is as before: an email only business is refused, a form goes by form", async () => {
  process.env.DEMO_ALL_CALLS = "off";
  assert.equal(chooseChannel(SHAPES["email only"]).way, "none");
  assert.equal(chooseChannel(SHAPES.form).way, "form");
  assert.ok(chooseChannel(SHAPES["online booking"]).bookingLink);
  assert.equal(canBook(SHAPES["free bookings used"]), false);
});
