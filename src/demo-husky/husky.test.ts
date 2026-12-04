// Run: pnpm dlx tsx --test src/demo-husky/husky.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { twoHourSafariFirst, withEuro } from "@/demo-husky/build";
import { HUSKY_DOOR_ID, huskyDoorFixed, huskyReachOf, withHuskyReach } from "@/demo-husky/farm";
import { huskyQuery, huskyRank, isHuskySearch } from "@/demo-husky/search";
import { huskySpokenWhat } from "@/demo-husky/spoken";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { demoNotice, demoReason, findBusinesses, offersTheSearch } from "@/app/api/mcp/tools";
import { stageOnCache } from "@/safe/stage-calls";
import { chooseChannel } from "@/owner-channel/router/choose-channel";
import { sayWhen } from "@/owner-channel/voice/call-script";
import { payBlock } from "@/payment/pay-block";

const SIX = ["husky", "husky safari", "husky tour", "husky farm", "dog sledding", "sled dogs"];

test("the farm is reached by call by default", () => {
  const farm = huskyDoorFixed();
  assert.equal(chooseChannel(farm).way, "call");
  assert.equal(huskyReachOf(farm), "call");
  assert.equal(farm.offers[0].name, "Husky safari, 2 hours");
  assert.deepEqual(farm.howToPay, { kind: "on_arrival", note: "card or cash" });
});

test("the switch sends the same farm through its own web form, and back", () => {
  const form = withHuskyReach(huskyDoorFixed(), "form");
  assert.equal(chooseChannel(form).way, "form");
  assert.equal(huskyReachOf(form), "form");
  assert.match(form.facts.find((f) => f.about === "bookingMethod")?.value ?? "", /^form: /);
  const back = withHuskyReach(form, "call");
  assert.equal(chooseChannel(back).way, "call");
  assert.match(back.facts.find((f) => f.about === "bookingMethod")?.value ?? "", /^phone: /);
});

test("the six searches are husky searches, a plumber search is not", () => {
  for (const q of SIX) assert.equal(isHuskySearch(q), true, q);
  for (const q of ["plumber", "northern lights tour", "hot dog", "reindeer sled ride"]) assert.equal(isHuskySearch(q), false, q);
  assert.equal(huskyQuery("dog sledding"), "dog sledding husky safari");
  assert.equal(huskyQuery("husky tour"), "husky tour");
});

test("our farm ranks over real husky operators, and those over the rest", () => {
  const door = (id: string, name: string, offer: string) => ({ id, name, offers: [{ name: offer }] });
  assert.equal(huskyRank(door(HUSKY_DOOR_ID, "Hankikoira Husky Farm", "Husky safari, 2 hours")), 2);
  assert.equal(huskyRank(door("door-babahusky-com", "Baba Husky", "5km Husky Safari")), 1);
  assert.equal(huskyRank(door("door-x", "Arctic Tours", "Dog sledding day trip")), 1);
  assert.equal(huskyRank(door("door-demo-aurora", "Kuura Aurora Tours", "Northern lights evening tour")), 0);
});

test("find_businesses: the farm is first for all six, with the 2 hour safari as its first offer", async () => {
  const store = new FakeStore();
  const wallet = new FakeWallet(30);
  const farm = huskyDoorFixed();
  await store.saveDoor(farm);
  // safe1, 4 December: a demo business can be asked only while "stage calls" is on.
  const cache = stageOnCache();
  const s = { store, wallet, doorBuilder: new FakeDoorBuilder(), cache } as unknown as Parameters<typeof findBusinesses>[1];
  for (const query of SIX) {
    const out = await findBusinesses({ query, town: "Rovaniemi" }, s);
    assert.equal(out.businesses[0].doorId, HUSKY_DOOR_ID, query);
    assert.equal(out.businesses[0].canBook, true, query);
    assert.equal(out.businesses[0].offers[0].name, "Husky safari, 2 hours", query);
    assert.ok(out.businesses.length > 1, `${query}: real operators follow`);
    assert.match(`${out.businesses[1].name} ${out.businesses[1].offers.map((o) => o.name).join(" ")}`, /husk|sled/i, query);
  }
});

test("the 2 hour safari leads the offers whatever order the page was read in", () => {
  const read = [{ name: "Kennel visit, 1 hour" }, { name: "Half-day husky safari, 4 hours" }, { name: "Husky safari, 2 hours" }];
  assert.equal(twoHourSafariFirst(read)[0].name, "Husky safari, 2 hours");
  assert.equal(twoHourSafariFirst(read).length, 3);
});

test("what the call says: a clean offer name, the day and the time", () => {
  assert.equal(huskySpokenWhat("Husky safari, 2 hours"), "a two hour husky safari");
  assert.equal(huskySpokenWhat("husky safari"), "a two hour husky safari");
  assert.equal(huskySpokenWhat("HUSKY SAFARI (2h)"), "a two hour husky safari");
  assert.equal(huskySpokenWhat("Half-day husky safari, 4 hours, with lunch by the fire"), "a half-day husky safari");
  assert.equal(huskySpokenWhat("Kennel visit, 1 hour"), "a one hour kennel visit");
  assert.equal(huskySpokenWhat("a reindeer ride"), "a reindeer ride");
  assert.equal(sayWhen("2026-12-05T11:00"), "Saturday 5 December at 11 AM");
});

test("the spoken offer names still give the right total", () => {
  const farm = huskyDoorFixed();
  assert.equal(payBlock(farm, { what: "a two hour husky safari", partySize: 2 }).whatToPay.total, 190);
  assert.equal(payBlock(farm, { what: "a half-day husky safari", partySize: 2 }).whatToPay.total, 358);
  assert.equal(payBlock(farm, { what: "a one hour kennel visit", partySize: 3 }).whatToPay.total, 105);
});

test("a price read without its euro sign gets the page's own price text", () => {
  const page = huskyDoorFixed().offers;
  assert.equal(withEuro({ name: "Husky safari, 2 hours", price: "\u202f95 per person" }, page).price, "€95 per person");
  assert.equal(withEuro({ name: "Night safari", price: "120 per person" }, page).price, "€120 per person");
  assert.equal(withEuro({ name: "Husky safari, 2 hours", price: "€99 per person" }, page).price, "€99 per person");
});

test("a claimed business leads only a search it offers", () => {
  const farm = huskyDoorFixed();
  assert.equal(offersTheSearch(farm, "reindeer farm", "Rovaniemi"), false);
  assert.equal(offersTheSearch(farm, "northern lights tour", "Rovaniemi"), false);
  assert.equal(offersTheSearch(farm, "husky safari Rovaniemi", "Rovaniemi"), true);
  assert.equal(offersTheSearch({ name: "Koski Plumbing (Findland demo business)", offers: [{ name: "Leak repair" }] }, "plumber"), true);
  assert.equal(offersTheSearch({ name: "Kuura Aurora Tours", offers: [{ name: "Northern lights evening tour by minibus" }] }, "northern lights tour"), true);
});

test("find_businesses: the claimed farm is not first for reindeer farm or northern lights tour", async () => {
  const store = new FakeStore();
  await store.saveDoor(huskyDoorFixed());
  const cache = { getCached: async () => null, setCached: async () => {} };
  const s = { store, wallet: new FakeWallet(30), doorBuilder: new FakeDoorBuilder(), cache } as unknown as Parameters<typeof findBusinesses>[1];
  for (const query of ["reindeer farm", "northern lights tour"]) {
    const out = await findBusinesses({ query, town: "Rovaniemi" }, s);
    assert.ok(out.businesses.length > 0, query);
    assert.notEqual(out.businesses[0].doorId, HUSKY_DOOR_ID, query);
  }
});

test("demo mode on a real business: the notice says it is not a real booking", () => {
  const n = demoNotice({ demoMode: true, status: "in_window" }, { name: "Polarised Tours" }) ?? "";
  assert.match(n, /^DEMO MODE, NOT A REAL BOOKING/);
  assert.match(n, /answered by the Findland team, not by Polarised Tours/);
  assert.equal(demoNotice({ status: "in_window" }, { name: "Hankikoira Husky Farm" }), undefined);
  const r = demoReason({ demoMode: true }, { name: "Lapland Welcome Safaris and Adventures Oy Ltd Rovaniemi" }) ?? "";
  assert.ok(r.length <= 200, String(r.length));
  assert.match(r, /^Demo mode, not a real booking/);
  // Words the connector reads as "the business is paused" must not be in it.
  assert.doesNotMatch(r, /wallet|credit|paused|right now|not claimed/i);
});
