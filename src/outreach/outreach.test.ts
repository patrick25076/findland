// Run: pnpm dlx tsx --test src/outreach/outreach.test.ts
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { WalletService } from "@/contracts/wallet-service";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { createBookingFlow } from "@/flow/booking-flow";
import { BoatFormChannel } from "@/owner-channel/form/boat-channel";
import { createRoutedChannel } from "@/owner-channel/router/routed-channel";
import { chooseChannel } from "@/owner-channel/router/choose-channel";
import { VoiceOwnerChannel } from "@/owner-channel/voice/voice-channel";
import { claimUrl, FREE_BOOKINGS, freeBookingsLeft } from "./free-bookings";
import { demoNote, isRedirected, outreachMode } from "./mode";
import { canBook, reachWays } from "./reach";
import { outreachTarget, TEAM_FORM_URL } from "./target";

const TEAM_PHONE = "+40 700 000 001";
const REAL_PHONE = "+358 40 765 4321";
const REAL_EMAIL = "varaukset@arctic-real-tours.example";
const REAL_HOST = "arctic-real-tours.example";
const site = `https://${REAL_HOST}`;
const readAt = "2026-12-03T08:00:00.000Z";
const fact = (about: string, value: string, path: string) => ({ about, value, sourceUrl: `${site}${path}`, readAt });

const real = (extra: Partial<Door> = {}): Door => ({
  id: "door-arctic-real-tours-example",
  name: "Arctic Real Tours",
  town: "Rovaniemi",
  website: site,
  offers: [{ name: "Northern lights tour", price: "€95" }],
  hours: `Daily 9 to 17, call ${REAL_PHONE}`,
  phone: REAL_PHONE,
  email: REAL_EMAIL,
  bookingMethod: "phone",
  status: "unclaimed",
  ownerContact: REAL_PHONE,
  facts: [
    fact("phone", REAL_PHONE, "/contact"),
    fact("email", REAL_EMAIL, "/contact"),
    fact("bookingMethod", "Call us to book", "/contact"),
  ],
  ...extra,
});

const env = { ...process.env };
beforeEach(() => {
  delete process.env.OUTREACH_MODE;
  // This file tests the free bookings and the way picked from what was found: the rules of live mode, and of
  // demo mode with DEMO_ALL_CALLS off. The all-calls rule (on by default in demo mode since husky2) has its
  // own file with the same safety checks: src/outreach/demo-all-calls.test.ts.
  process.env.DEMO_ALL_CALLS = "off";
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

// A wallet that fails the test when anything touches it: free bookings never reach CREEM.
const noWallet = new Proxy({} as WalletService, {
  get: (_t, prop) => () => {
    throw new Error(`wallet.${String(prop)} must not be called for a free booking`);
  },
});

function setup(door: Door, wallet: WalletService = noWallet) {
  let t = new Date("2026-12-03T12:00:00.000Z").getTime();
  const store = new FakeStore();
  const seen: { way: string; door: Door; booking: Booking }[] = [];
  const spy = (way: "link" | "call" | "form"): OwnerChannel => ({
    async send(d, b) {
      seen.push({ way, door: d, booking: b });
      return { ref: `${way}-ref`, way };
    },
  });
  const channel = createRoutedChannel({ store, link: spy("link"), call: spy("call"), form: spy("form") });
  const flow = createBookingFlow({ store, wallet, channel, reader: new FakeAnswerReader(), windowMs: 20_000, now: () => new Date(t) });
  return { store, flow, seen, tick: (ms: number) => (t += ms), ready: store.saveDoor(door) };
}

const left = async (store: FakeStore, door: Door) => freeBookingsLeft((await store.getDoor(door.id))!);

// ---- the counter ----

test("every business starts with 5 free bookings, and reach comes from what was found", () => {
  assert.equal(FREE_BOOKINGS, 5);
  assert.equal(freeBookingsLeft(real()), 5);
  assert.equal(freeBookingsLeft(real({ freeBookingsLeft: 2 })), 2);
  assert.deepEqual(reachWays(real()), ["call", "email"]);
  assert.deepEqual(reachWays(real({ bookingMethod: "form", phone: undefined, email: undefined })), ["form"]);
  assert.deepEqual(reachWays(real({ bookingMethod: "online" })), ["online", "call", "email"]);
  assert.deepEqual(reachWays(real({ bookingMethod: "unknown", phone: undefined, email: undefined })), []);
  assert.equal(canBook(real()), true);
  assert.equal(canBook(real({ freeBookingsLeft: 0 })), false);
  assert.equal(canBook(real({ bookingMethod: "unknown", phone: undefined, email: undefined })), false);
  assert.equal(canBook(real({ status: "claimed" }), { credits: 3, held: 0 }), true);
  assert.equal(canBook(real({ status: "claimed" }), { credits: 0, held: 0 }), false);
  assert.equal(canBook(real({ status: "off" }), { credits: 3, held: 0 }), false);
});

test("a confirmed booking uses one free booking: 5 becomes 4, nothing is charged", async () => {
  const door = real();
  const { store, flow, tick, ready } = setup(door);
  await ready;
  const b = await flow.request(req(door));
  assert.equal(b.status, "sent_to_owner");
  assert.equal(await left(store, door), 5, "a request alone uses nothing");

  const c = await flow.answer(b.id, { kind: "yes" });
  assert.equal(c.status, "in_window");
  assert.equal(c.paidBy, "free");
  assert.equal(await left(store, door), 4);

  tick(20_000);
  const done = await flow.get(b.id);
  assert.equal(done.status, "charged");
  assert.equal(done.chargeId, `free-${b.id}`);
  assert.equal(await left(store, door), 4);
  const texts = (await store.listLog()).map((e) => e.text);
  assert.ok(texts.includes("free booking 1 of 5 used, nothing charged. 4 free bookings left"));
});

test("declined, another time and cancelled bookings use no free booking", async () => {
  const door = real();
  const { store, flow, ready } = setup(door);
  await ready;
  await flow.answer((await flow.request(req(door))).id, { kind: "no" });
  await flow.answer((await flow.request(req(door))).id, { kind: "other_time", otherTime: "2026-12-05T21:00:00+02:00" });
  assert.equal(await left(store, door), 5);
  const b = await flow.request(req(door));
  await flow.answer(b.id, { kind: "yes" });
  assert.equal(await left(store, door), 4);
  assert.equal((await flow.cancel(b.id)).status, "cancelled");
  assert.equal(await left(store, door), 5, "cancelled in the window: the free booking comes back");
});

test("the fifth booking is confirmed, the sixth request is held with the claim message", async () => {
  const door = real();
  const { store, flow, seen, ready } = setup(door);
  await ready;
  for (let i = 1; i <= 5; i++) {
    const b = await flow.request(req(door));
    assert.equal(b.status, "sent_to_owner", `request ${i}`);
    assert.equal((await flow.answer(b.id, { kind: "yes" })).status, "in_window", `confirm ${i}`);
    assert.equal(await left(store, door), 5 - i);
  }
  assert.equal(seen.length, 5);

  const sixth = await flow.request(req(door));
  assert.equal(sixth.status, "refused");
  assert.match(sixth.refusedReason!, /^held: Arctic Real Tours has used its 5 free bookings through Findland/);
  assert.match(sixth.refusedReason!, /claim it and top up/);
  assert.equal(seen.length, 5, "a held request is not sent");
  const texts = (await store.listLog()).map((e) => e.text);
  const message = texts.find((t) => t.startsWith("Message for the owner of Arctic Real Tours"));
  assert.ok(message, "the owner message is in the log");
  assert.ok(message.includes("You have received 5 bookings through Findland; claim your profile and top up to keep receiving them"));
  assert.ok(message.includes(claimUrl(door)));
  assert.equal(claimUrl(door), "https://findland.app/claim/door-arctic-real-tours-example");
  assert.ok(message.includes("not sent to the business"));
});

test("two requests open with one free booking left: the second confirm is held", async () => {
  const door = real({ freeBookingsLeft: 1 });
  const { store, flow, ready } = setup(door);
  await ready;
  const a = await flow.request(req(door));
  const b = await flow.request(req(door));
  assert.equal((await flow.answer(a.id, { kind: "yes" })).status, "in_window");
  const second = await flow.answer(b.id, { kind: "yes" });
  assert.equal(second.status, "refused");
  assert.match(second.refusedReason!, /^held:/);
  assert.equal(await left(store, door), 0);
});

test("a claimed business pays the fee in credits, as before", async () => {
  const door = real({ status: "claimed", reachBy: "link" });
  const wallet = new FakeWallet(1);
  const { flow, tick, ready } = setup(door, wallet);
  await ready;
  const b = await flow.request(req(door));
  const c = await flow.answer(b.id, { kind: "yes" });
  assert.equal(c.paidBy, "credits");
  tick(20_000);
  assert.equal((await flow.get(b.id)).status, "charged");
  assert.equal((await wallet.balance(door.id)).credits, 0);
  const next = await flow.request(req(door));
  assert.equal(next.status, "refused");
  assert.equal(next.refusedReason, "wallet empty");
});

// ---- the channel choice for a business nobody has claimed ----

test("unclaimed: call when a phone was found, form when only a form was found", () => {
  assert.equal(chooseChannel(real()).way, "call");
  const form = chooseChannel(real({ bookingMethod: "form", phone: undefined, email: undefined }));
  assert.equal(form.way, "form");
  assert.equal(chooseChannel(real({ bookingMethod: "form" })).way, "form");
});

test("email is not built yet: the reason says so and the request falls back to call or form", () => {
  const withPhone = chooseChannel(real({ bookingMethod: "email" }));
  assert.equal(withPhone.way, "call");
  assert.match(withPhone.reason, /sending a request by email is not built yet/);
  const withForm = chooseChannel(real({ bookingMethod: "form", phone: undefined }));
  assert.equal(withForm.way, "form");
  assert.match(withForm.reason, /sending a request by email is not built yet/);
  const emailOnly = chooseChannel(real({ bookingMethod: "email", phone: undefined }));
  assert.equal(emailOnly.way, "none");
  assert.match(emailOnly.reason, /sending a request by email is not built yet/);
});

test("email only: the request is refused with the honest reason and nothing is sent", async () => {
  const door = real({ bookingMethod: "email", phone: undefined });
  const { flow, seen, ready } = setup(door);
  await ready;
  const b = await flow.request(req(door));
  assert.equal(b.status, "refused");
  assert.match(b.refusedReason!, /email is not built yet/);
  assert.equal(seen.length, 0);
});

test("online booking system: the link is handed over, nothing is sent, no free booking is used", async () => {
  const door = real({ bookingMethod: "online", facts: [fact("bookingMethod", "Book online", "/book")] });
  assert.deepEqual(chooseChannel(door).bookingLink, { url: `${site}/book`, sourceUrl: `${site}/book` });
  const { store, flow, seen, ready } = setup(door);
  await ready;
  const b = await flow.request(req(door));
  assert.equal(b.status, "requested");
  assert.equal(b.demoMode, undefined);
  assert.equal(seen.length, 0);
  assert.equal(await left(store, door), 5);
});

// ---- THE SAFETY SWITCH ----

test("demo is the default mode, and only the exact word live leaves it", () => {
  assert.equal(outreachMode(), "demo");
  for (const v of ["", "demo", "DEMO", "prod", "real", "1", "true", "on", "liv", "live!", "production"]) {
    process.env.OUTREACH_MODE = v;
    assert.equal(outreachMode(), "demo", `OUTREACH_MODE=${v}`);
    assert.equal(isRedirected(real()), true);
  }
  process.env.OUTREACH_MODE = "live";
  assert.equal(outreachMode(), "live");
});

const holdsRealContact = (value: unknown) => {
  const text = JSON.stringify(value);
  const digits = REAL_PHONE.replace(/\D/g, "");
  return text.includes(REAL_PHONE) || text.replace(/[\s()-]/g, "").includes(digits) || text.includes(REAL_EMAIL) || text.includes(REAL_HOST);
};

// Every shape of real business: each booking method, with and without phone, email and form, claimed or not.
function everyRealDoor(): Door[] {
  const doors: Door[] = [];
  for (const status of ["unclaimed", "claimed"] as const) {
    for (const bookingMethod of ["phone", "email", "form", "online", "unknown"] as const) {
      for (const phone of [REAL_PHONE, undefined]) {
        for (const email of [REAL_EMAIL, undefined]) {
          for (const reachBy of [undefined, "link", "call"] as const) {
            doors.push(real({ status, bookingMethod, phone, email, reachBy, formOn: true }));
          }
        }
      }
    }
  }
  return doors;
}

test("demo mode: the target of a real business holds none of its contact details", () => {
  for (const door of everyRealDoor()) {
    const t = outreachTarget(door);
    assert.equal(t.redirected, true);
    assert.equal(holdsRealContact(t.door), false, JSON.stringify(t.door));
    assert.equal(t.door.phone, TEAM_PHONE);
    assert.equal(t.door.website, TEAM_FORM_URL);
    assert.equal(t.door.email, undefined);
    assert.equal(t.door.ownerContact, undefined);
  }
  delete process.env.OWNER_TEST_PHONE;
  assert.equal(outreachTarget(real()).door.phone, undefined, "no team phone set: no phone at all, never the real one");
});

test("demo mode: no channel is ever handed a real phone, email or form, for any shape of business", async () => {
  let sends = 0;
  for (const door of everyRealDoor()) {
    const { flow, seen, store, ready } = setup(door, new FakeWallet(5));
    await ready;
    const b = await flow.request(req(door));
    for (const s of seen) {
      sends++;
      assert.equal(holdsRealContact(s.door), false, `${s.way} got a real contact: ${JSON.stringify(s.door)}`);
      assert.equal(s.door.phone, TEAM_PHONE);
      assert.equal(s.door.website, TEAM_FORM_URL);
      assert.equal(s.booking.demoMode, true);
    }
    if (b.status === "sent_to_owner") {
      assert.equal(b.demoMode, true);
      assert.equal(b.demoNote, "demo mode: the request was answered by the Findland team, not sent to Arctic Real Tours");
      const texts = (await store.listLog()).map((e) => e.text);
      assert.ok(texts.some((t) => /Demo mode: .*nothing is sent to Arctic Real Tours/.test(t)), texts.join(" | "));
      assert.ok(texts.some((t) => t.startsWith("sent_to_owner") && t.includes(b.demoNote!)));
    }
  }
  assert.ok(sends > 30, `only ${sends} sends were checked`);
});

test("demo mode: with the real voice and form channels, nothing on the network names the business's contacts", async () => {
  process.env.VOICE_AGENT_URL = "https://voice.findland.app";
  process.env.BOAT_API_KEY = "test-key";
  const calls: { url: string; body: string }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body ?? "") });
    return new Response(JSON.stringify({ ref: "CA1", url: "https://voice.findland.app/x", bookingId: "b", started: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  try {
    for (const door of everyRealDoor()) {
      const store = new FakeStore();
      await store.saveDoor(door);
      const link: OwnerChannel = { send: async () => ({ ref: "confirm page" }) };
      const channel = createRoutedChannel({ store, link, call: new VoiceOwnerChannel(), form: new BoatFormChannel() });
      const flow = createBookingFlow({ store, wallet: new FakeWallet(5), channel, reader: new FakeAnswerReader() });
      await flow.request(req(door));
    }
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.ok(calls.length > 20, `only ${calls.length} network calls were checked`);
  const allowed = ["https://voice.findland.app/calls", "https://findland.app/api/form/fill"];
  for (const c of calls) {
    assert.ok(allowed.includes(c.url), `unexpected address ${c.url}`);
    assert.equal(holdsRealContact(c.url), false);
    assert.equal(holdsRealContact(c.body), false, `a real contact left the app: ${c.body}`);
    if (c.url.endsWith("/calls")) assert.equal(JSON.parse(c.body).door.phone, TEAM_PHONE);
  }
});

test("the team's own demo businesses are not redirected and carry no demo label", async () => {
  const ours = real({ id: "door-demo-business", name: "Koski Plumbing (Findland demo business)", status: "claimed", reachBy: "link" });
  assert.equal(isRedirected(ours), false);
  assert.equal(demoNote(ours), undefined);
  assert.equal(outreachTarget(ours).door, ours);
  const { flow, ready } = setup(ours, new FakeWallet(3));
  await ready;
  const b = await flow.request(req(ours));
  assert.equal(b.status, "sent_to_owner");
  assert.equal(b.demoMode, undefined);
});
