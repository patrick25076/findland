// Run: pnpm dlx tsx --test src/find/fast-find.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Door } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import { findBusinesses, type ToolServices } from "@/app/api/mcp/tools";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeOwnerChannel } from "@/fakes/fake-owner-channel";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { HUSKY_FARM_ID } from "@/fakes/husky-farm";
import { LIVE_CACHE_SECONDS, type FindCache } from "@/find/fast-find";

// These tests describe the rules of live mode, and of demo mode with DEMO_ALL_CALLS off. The all-calls rule
// (on by default in demo mode since husky2) is tested in src/outreach/demo-all-calls.test.ts.
process.env.DEMO_ALL_CALLS = "off";

const door = (id: string, name: string, extra: Partial<Door> = {}): Door => ({
  id,
  name,
  town: "Rovaniemi",
  offers: [],
  bookingMethod: "phone",
  status: "unclaimed",
  facts: [],
  ...extra,
});

function setup(liveDoors: Door[] = []) {
  const calls: string[] = [];
  const doorBuilder: DoorBuilder = {
    build: async () => liveDoors[0],
    find: async (search) => {
      calls.push(search);
      return structuredClone(liveDoors);
    },
  };
  const kept = new Map<string, { value: string; seconds: number }>();
  const cache: FindCache = {
    getCached: async (k) => kept.get(k)?.value ?? null,
    setCached: async (k, value, seconds) => void kept.set(k, { value, seconds }),
  };
  const store = new FakeStore();
  const wallet = new FakeWallet();
  const s: ToolServices = {
    store,
    wallet,
    doorBuilder,
    cache,
    channel: new FakeOwnerChannel(),
    reader: new FakeAnswerReader(),
  };
  return { s, store, wallet, calls, kept };
}

test("husky safari in Rovaniemi answers from the town file, no live build", async () => {
  const { s, calls, store } = setup();
  const out = await findBusinesses({ query: "husky safari", town: "Rovaniemi" }, s);
  assert.equal(calls.length, 0);
  assert.equal(out.count, 5);
  assert.ok(out.businesses.some((b) => b.doorId === "door-huskypoint-fi"));
  assert.ok(await store.getDoor(out.businesses[1].doorId), "a returned town door can be read with get_door");
});

test("plumber with no town answers from the town file, no live build", async () => {
  const { s, calls } = setup();
  const out = await findBusinesses({ query: "plumber" }, s);
  assert.equal(calls.length, 0);
  assert.ok(out.count >= 3);
  assert.ok(out.businesses.some((b) => b.doorId === "door-putkimiesrovaniemi-fi"));
});

test("a claimed door with credits comes before the town file's unclaimed doors", async () => {
  const { s, store, wallet } = setup();
  await wallet.topUp(HUSKY_FARM_ID, 3);
  await store.saveDoor(door("door-demo-business", "Koski Plumbing", { status: "claimed" }));
  await wallet.topUp("door-demo-business", 3);

  const husky = await findBusinesses({ query: "husky safari", town: "Rovaniemi" }, s);
  assert.equal(husky.businesses[0].doorId, HUSKY_FARM_ID);
  assert.equal(husky.businesses[0].canBook, true);
  // An unclaimed business that can be reached is bookable too: it has 5 free bookings.
  const unclaimed = husky.businesses.find((b) => !b.claimed && b.canBook);
  assert.ok(unclaimed, "an unclaimed, reachable business can be booked");
  assert.equal(unclaimed.freeBookingsLeft, 5);
  assert.equal(unclaimed.demoMode, true);

  const plumber = await findBusinesses({ query: "plumber" }, s);
  assert.equal(plumber.businesses[0].doorId, "door-demo-business");
  assert.equal(plumber.businesses[0].canBook, true);
});

test("a town file door claimed in the store is returned as claimed", async () => {
  const { s, store, wallet } = setup();
  await findBusinesses({ query: "plumber", town: "Rovaniemi" }, s);
  const saved = await store.getDoor("door-lvi-lamsa-fi");
  assert.ok(saved);
  await store.saveDoor({ ...saved, status: "claimed" });
  await wallet.topUp(saved.id, 2);
  const out = await findBusinesses({ query: "plumber", town: "Rovaniemi" }, s);
  assert.equal(out.businesses[0].doorId, "door-lvi-lamsa-fi");
  assert.equal(out.businesses[0].canBook, true);
});

test("fewer than three matches: builds live once, then answers from the 15 minute cache", async () => {
  const live = [door("door-a", "Hammas A", { town: "Oulu" }), door("door-b", "Hammas B", { town: "Oulu" })];
  const { s, calls, kept, store, wallet } = setup(live);
  const first = await findBusinesses({ query: "dentist", town: "Oulu" }, s);
  assert.deepEqual(calls, ["dentist Oulu"]);
  assert.equal(first.count, 2);
  assert.equal([...kept.values()][0].seconds, LIVE_CACHE_SECONDS);

  const second = await findBusinesses({ query: "dentist", town: "Oulu" }, s);
  assert.equal(calls.length, 1, "second search does not build again");
  assert.deepEqual(second.businesses.map((b) => b.doorId).sort(), ["door-a", "door-b"]);

  await store.saveDoor({ ...live[1], status: "claimed" });
  await wallet.topUp("door-b", 1);
  const third = await findBusinesses({ query: "dentist", town: "Oulu" }, s);
  assert.equal(calls.length, 1);
  assert.equal(third.businesses[0].doorId, "door-b", "a door claimed after the build is not hidden by the cache");
  assert.equal(third.businesses[0].canBook, true);

  await findBusinesses({ query: "dentist", town: "Kemi" }, s);
  assert.equal(calls.length, 2, "another town is another cache entry");
});
