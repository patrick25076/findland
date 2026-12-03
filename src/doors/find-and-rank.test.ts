// Run: pnpm dlx tsx --test src/doors/find-and-rank.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import { findAndRank } from "@/doors/find-and-rank";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { huskyFarm, HUSKY_FARM_ID } from "@/fakes/husky-farm";

const plumber = (id: string, extra: Partial<Door> = {}): Door => ({
  ...structuredClone(huskyFarm),
  id,
  name: `Plumber ${id}`,
  town: "Helsinki",
  offers: [{ name: "Leaking pipe repair" }],
  facts: [],
  limits: { maxPartySize: 1, days: ["mon", "tue", "wed", "thu", "fri"], fromHour: 8, toHour: 16 },
  ...extra,
});

function setup(doors: Door[], credits = 3) {
  const store = new FakeStore();
  const wallet = new FakeWallet(credits);
  const doorBuilder: DoorBuilder = {
    build: async () => structuredClone(doors[0]),
    find: async () => structuredClone(doors),
  };
  return { store, wallet, deps: { store, wallet, doorBuilder } };
}

// Friday 2026-12-04, 9:00 Helsinki
const ask = { query: "plumber leaking pipe", town: "Helsinki", when: "2026-12-04T09:00", partySize: 1 };

test("a claimed door with credits comes before an unclaimed one", async () => {
  const { deps } = setup([plumber("a", { status: "unclaimed", limits: undefined }), plumber("b")]);
  const r = await findAndRank(ask, deps, { random: () => 0 });
  assert.deepEqual(r.map((x) => x.door.id), ["b", "a"]);
  assert.equal(r[0].bookable, true);
  assert.equal(r[1].bookable, false);
});

test("a claimed door with an empty wallet ranks with facts-only doors", async () => {
  const { deps, wallet } = setup([plumber("a", { status: "unclaimed", limits: undefined }), plumber("b")], 1);
  await wallet.hold("b", "held-1");
  const r = await findAndRank(ask, deps, { random: () => 0 });
  assert.equal(r.find((x) => x.door.id === "b")?.bookable, false);
});

test("a door over its party limit is left out", async () => {
  const { deps } = setup([plumber("small"), plumber("big", { limits: { ...plumber("x").limits!, maxPartySize: 6 } })]);
  const r = await findAndRank({ ...ask, partySize: 3 }, deps);
  assert.deepEqual(r.map((x) => x.door.id), ["big"]);
});

test("a door full for that slot is left out", async () => {
  const { deps, store } = setup([plumber("a"), plumber("b")]);
  const at = "2026-12-03T10:00:00.000Z";
  const taken: Booking = {
    id: "bk1",
    doorId: "a",
    request: { doorId: "a", what: "Leaking pipe repair", when: "2026-12-04T09:00", partySize: 1, guestName: "Anna" },
    status: "in_window",
    createdAt: at,
    updatedAt: at,
  };
  await store.saveBooking(taken);
  assert.deepEqual((await findAndRank(ask, deps)).map((x) => x.door.id), ["b"]);
  const later = await findAndRank({ ...ask, when: "2026-12-04T11:00" }, deps);
  assert.equal(later.length, 2);
});

test("a door outside its days or hours comes after one that fits", async () => {
  const { deps } = setup([plumber("weekend", { limits: { maxPartySize: 1, days: ["sat"], fromHour: 8, toHour: 16 } }), plumber("ok")]);
  const r = await findAndRank(ask, deps, { random: () => 0 });
  assert.deepEqual(r.map((x) => x.door.id), ["ok", "weekend"]);
  assert.equal(r[1].fits, false);
  assert.match(r[1].whyNot ?? "", /only on sat/);
});

test("the owner who answers more reliably comes first", async () => {
  const { deps, store } = setup([plumber("slow"), plumber("fast")]);
  const at = "2026-12-01T10:00:00.000Z";
  const b = (id: string, doorId: string, status: Booking["status"]): Booking => ({
    id,
    doorId,
    request: { doorId, what: "x", when: "2026-12-01T09:00", partySize: 1, guestName: "G" },
    status,
    createdAt: at,
    updatedAt: at,
  });
  await store.saveBooking(b("1", "slow", "sent_to_owner"));
  await store.saveBooking(b("2", "slow", "charged"));
  await store.saveBooking(b("3", "fast", "charged"));
  const r = await findAndRank(ask, deps, { random: () => 0 });
  assert.deepEqual(r.map((x) => x.door.id), ["fast", "slow"]);
});

test("two equal doors swap places across repeated calls", async () => {
  const { deps } = setup([plumber("a"), plumber("b")]);
  const firsts = new Set<string>();
  for (let i = 0; i < 40; i++) firsts.add((await findAndRank(ask, deps))[0].door.id);
  assert.deepEqual([...firsts].sort(), ["a", "b"]);
});

test("returns at most 5, reuses stored doors, and keeps the seeded husky farm out of a plumber search", async () => {
  const many = ["a", "b", "c", "d", "e", "f", "g"].map((id) => plumber(id));
  const { deps, store } = setup(many);
  const r = await findAndRank(ask, deps);
  assert.equal(r.length, 5);
  assert.ok(!r.some((x) => x.door.id === HUSKY_FARM_ID));
  assert.ok(await store.getDoor("g"));
});
