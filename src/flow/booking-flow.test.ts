// Run: pnpm dlx tsx --test src/flow/booking-flow.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeOwnerChannel } from "@/fakes/fake-owner-channel";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { HUSKY_FARM_ID } from "@/fakes/husky-farm";
import { createBookingFlow } from "@/flow/booking-flow";

// These tests describe the rules of live mode, and of demo mode with DEMO_ALL_CALLS off. The all-calls rule
// (on by default in demo mode since husky2) is tested in src/outreach/demo-all-calls.test.ts.
process.env.DEMO_ALL_CALLS = "off";

function setup(credits = 1) {
  let t = new Date("2026-12-03T12:00:00.000Z").getTime();
  const store = new FakeStore();
  const wallet = new FakeWallet(credits);
  const channel = new FakeOwnerChannel();
  const flow = createBookingFlow({
    store,
    wallet,
    channel,
    reader: new FakeAnswerReader(),
    windowMs: 20_000,
    now: () => new Date(t),
  });
  const tick = (ms: number) => (t += ms);
  const credits_ = async () => (await wallet.balance(HUSKY_FARM_ID)).credits;
  return { store, wallet, channel, flow, tick, credits: credits_ };
}

const req = (extra: object = {}) => ({
  doorId: HUSKY_FARM_ID,
  what: "Husky safari, 2 hours",
  when: "2026-12-04T10:00:00+02:00",
  partySize: 2,
  guestName: "Anna",
  ...extra,
});

test("happy path: requested, sent, confirmed, window, charged once", async () => {
  const { flow, tick, credits, channel, store } = setup(1);
  const b = await flow.request(req());
  assert.equal(b.status, "sent_to_owner");
  assert.equal(channel.sent.length, 1);

  const c = await flow.answerSaid(b.id, "Yes, that works for us");
  assert.equal(c.status, "in_window");
  assert.equal(c.ownerAnswer?.kind, "yes");
  assert.equal((await flow.get(b.id)).status, "in_window");
  assert.equal(await credits(), 1);

  tick(20_000);
  const charged = await flow.get(b.id);
  assert.equal(charged.status, "charged");
  assert.ok(charged.chargeId);
  assert.equal(await credits(), 0);

  const steps = (await store.listLog()).filter((e) => e.bookingId === b.id).map((e) => e.text.split(":")[0]);
  for (const s of ["requested", "sent_to_owner", "confirmed", "in_window", "charged"]) assert.ok(steps.includes(s), s);
});

test("cancel inside the window: hold released, wallet unchanged", async () => {
  const { flow, tick, credits, wallet } = setup(1);
  const b = await flow.request(req());
  await flow.answerSaid(b.id, "Yes");
  tick(10_000);
  const c = await flow.cancel(b.id);
  assert.equal(c.status, "cancelled");
  tick(60_000);
  assert.equal((await flow.get(b.id)).status, "cancelled");
  assert.deepEqual(await wallet.balance(HUSKY_FARM_ID), { doorId: HUSKY_FARM_ID, credits: 1, held: 0 });
  assert.equal(await credits(), 1);
});

test("second charge attempt for the same booking does not charge again", async () => {
  const { flow, tick, credits, wallet } = setup(3);
  const b = await flow.request(req());
  await flow.answerSaid(b.id, "Yes");
  tick(20_000);
  const [x, y] = await Promise.all([flow.settle(b.id), flow.settle(b.id)]);
  const again = await flow.settleDue();
  const direct = await wallet.charge(HUSKY_FARM_ID, b.id);
  assert.equal(direct.alreadyCharged, true);
  assert.equal(x.chargeId, y.chargeId);
  assert.equal(direct.chargeId, x.chargeId);
  assert.equal(again.length, 0);
  assert.equal(await credits(), 2);
});

test("empty wallet: the next request is refused and never reaches the owner", async () => {
  const { flow, tick, channel } = setup(1);
  const first = await flow.request(req());
  await flow.answerSaid(first.id, "Yes");
  tick(20_000);
  assert.equal((await flow.get(first.id)).status, "charged");

  const next = await flow.request(req({ guestName: "Ben" }));
  assert.equal(next.status, "refused");
  assert.equal(next.refusedReason, "wallet empty");
  assert.equal(channel.sent.length, 1);
});

test("party larger than the owner's limit is refused", async () => {
  const { flow, channel, store } = setup(3);
  const b = await flow.request(req({ partySize: 7 }));
  assert.equal(b.status, "refused");
  assert.match(b.refusedReason ?? "", /larger than the limit of 6/);
  assert.equal(channel.sent.length, 0);
  assert.ok((await store.listLog()).some((e) => e.kind === "refusal" && e.bookingId === b.id));
});

test("door switched off, Sunday, and out of hours are refused", async () => {
  const { flow, store } = setup(3);
  assert.match((await flow.request(req({ when: "2026-12-06T10:00:00+02:00" }))).refusedReason ?? "", /sun/);
  assert.match((await flow.request(req({ when: "2026-12-04T18:00:00" }))).refusedReason ?? "", /outside/);
  const door = (await store.getDoor(HUSKY_FARM_ID))!;
  await store.saveDoor({ ...door, status: "off" });
  assert.equal((await flow.request(req())).refusedReason, "door is switched off");
});

test("owner declines or offers another time; same idempotency key returns the same booking", async () => {
  const { flow } = setup(3);
  const a = await flow.request(req({ idempotencyKey: "k1" }));
  const a2 = await flow.request(req({ idempotencyKey: "k1" }));
  assert.equal(a.id, a2.id);
  assert.equal((await flow.answerSaid(a.id, "Sorry, we are full")).status, "declined");
  const b = await flow.request(req());
  const c = await flow.answerSaid(b.id, "Could they come at 12 instead?");
  assert.equal(c.status, "counter_offer");
  assert.ok(c.ownerAnswer?.otherTime);
});

test("a repeated key returns the same booking in every open state, without a second send", async () => {
  const { flow, channel } = setup(3);
  const a = await flow.request(req({ idempotencyKey: "open" }));
  assert.equal(a.status, "sent_to_owner");
  assert.equal((await flow.request(req({ idempotencyKey: "open" }))).id, a.id);

  await flow.answerSaid(a.id, "Could they come at 12 instead?");
  const counter = await flow.request(req({ idempotencyKey: "open" }));
  assert.deepEqual([counter.id, counter.status], [a.id, "counter_offer"]);

  await flow.answerSaid(a.id, "Yes");
  const inWindow = await flow.request(req({ idempotencyKey: "open" }));
  assert.deepEqual([inWindow.id, inWindow.status], [a.id, "in_window"]);
  assert.equal(channel.sent.length, 1);
});

test("a key whose booking was cancelled, declined, refused or charged makes a new booking", async () => {
  const { flow, tick, channel, store } = setup(9);

  const cancelled = await flow.request(req({ idempotencyKey: "k-cancel" }));
  await flow.cancel(cancelled.id);
  const again = await flow.request(req({ idempotencyKey: "k-cancel" }));
  assert.notEqual(again.id, cancelled.id);
  assert.equal(again.status, "sent_to_owner");
  assert.equal((await flow.request(req({ idempotencyKey: "k-cancel" }))).id, again.id);

  const declined = await flow.request(req({ idempotencyKey: "k-no" }));
  await flow.answerSaid(declined.id, "Sorry, we are full");
  assert.notEqual((await flow.request(req({ idempotencyKey: "k-no" }))).id, declined.id);

  const refused = await flow.request(req({ idempotencyKey: "k-big", partySize: 20 }));
  assert.equal(refused.status, "refused");
  const smaller = await flow.request(req({ idempotencyKey: "k-big" }));
  assert.notEqual(smaller.id, refused.id);
  assert.equal(smaller.status, "sent_to_owner");

  const charged = await flow.request(req({ idempotencyKey: "k-paid" }));
  await flow.answerSaid(charged.id, "Yes");
  tick(20_000);
  assert.equal((await flow.get(charged.id)).status, "charged");
  assert.notEqual((await flow.request(req({ idempotencyKey: "k-paid" }))).id, charged.id);

  assert.equal((await store.getBooking(cancelled.id))?.status, "cancelled");
  assert.equal(channel.sent.length, 7);
});

test("the way the request went is stored on the booking and survives the answer and the cancel", async () => {
  const { store, wallet } = setup(3);
  const called = { send: async () => ({ ref: "voice 1", way: "call" as const }) };
  const flow = createBookingFlow({ store, wallet, channel: called, reader: new FakeAnswerReader(), windowMs: 20_000 });
  const b = await flow.request(req());
  assert.equal(b.channel, "call");
  assert.equal((await flow.answerSaid(b.id, "Yes")).channel, "call");
  assert.equal((await flow.get(b.id)).channel, "call");
  assert.equal((await flow.cancel(b.id)).channel, "call");
});

test("no way is stored when the channel does not name one, or when nothing was sent", async () => {
  const { flow, store, wallet } = setup(3);
  assert.equal((await flow.request(req())).channel, undefined);
  const down = { send: async () => Promise.reject(new Error("voice service is down")) };
  const failing = createBookingFlow({ store, wallet, channel: down, reader: new FakeAnswerReader() });
  const b = await failing.request(req());
  assert.equal(b.status, "requested");
  assert.equal(b.channel, undefined);
});
