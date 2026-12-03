// Run: pnpm dlx tsx --test src/owner-channel/router/router.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import { FakeStore } from "@/fakes/fake-store";
import { huskyFarm } from "@/fakes/husky-farm";
import { chooseChannel, reachLine } from "./choose-channel";
import { createRoutedChannel } from "./routed-channel";

const site = "https://putki-virtanen.example";
const readAt = "2026-12-03T08:00:00.000Z";
const fact = (about: string, value: string, path: string) => ({ about, value, sourceUrl: `${site}${path}`, readAt });

const base: Door = {
  ...huskyFarm,
  // The id starts with door-demo: one of ours, so demo mode does not redirect it and the plain wording is tested.
  id: "door-demo-putki-virtanen",
  name: "Putki Virtanen",
  website: site,
  status: "claimed",
  reachBy: undefined,
  phone: "+358 40 111 1111",
  email: undefined,
  bookingMethod: "phone",
  facts: [fact("phone", "+358 40 111 1111", "/yhteystiedot"), fact("bookingMethod", "phone: call us", "/yhteystiedot")],
};
const door = (extra: Partial<Door>): Door => ({ ...base, ...extra });
const formOnly = door({
  bookingMethod: "form",
  phone: undefined,
  facts: [fact("bookingMethod", "form: send a request", "/tarjouspyynto")],
});

test("link: owner chose the confirm page", () => {
  const c = chooseChannel(door({ reachBy: "link" }));
  assert.equal(c.way, "link");
  assert.equal(c.reason, "phone found on /yhteystiedot, owner chose link");
});

test("link is the default for a claimed door with no choice and no phone booking", () => {
  assert.equal(chooseChannel(door({ bookingMethod: "email", email: "a@b.example" })).way, "link");
  assert.equal(chooseChannel(door({ bookingMethod: "unknown", phone: undefined, facts: [] })).way, "link");
});

test("call: owner chose it", () => {
  const c = chooseChannel(door({ reachBy: "call", bookingMethod: "email" }));
  assert.equal(c.way, "call");
  assert.equal(c.reason, "phone found on /yhteystiedot, owner chose call");
});

test("call: the business takes bookings by phone and the owner made no choice", () => {
  const c = chooseChannel(door({}));
  assert.equal(c.way, "call");
  assert.match(c.reason, /phone found on \/yhteystiedot/);
});

test("form: web form only, no phone or email, owner switched it on", () => {
  const c = chooseChannel(formOnly, { formOn: true });
  assert.equal(c.way, "form");
  assert.match(c.reason, /web form found on \/tarjouspyynto/);
  assert.equal(reachLine(formOnly, { formOn: true }), "Requests reach this business by: form");
});

test("form is never used when the owner did not switch it on", () => {
  assert.equal(chooseChannel(formOnly).way, "link");
});

test("web form with a phone is link or call, never form", () => {
  for (const reachBy of [undefined, "link", "call"] as const) {
    const c = chooseChannel(door({ bookingMethod: "form", reachBy }), { formOn: true });
    assert.notEqual(c.way, "form");
    assert.equal(c.way, reachBy === "call" ? "call" : "link");
  }
  assert.equal(chooseChannel({ ...formOnly, email: "a@b.example" }, { formOn: true }).way, "link");
});

test("none: already bookable online, with the link and its source", () => {
  const online = door({
    bookingMethod: "online",
    reachBy: "call",
    facts: [fact("bookingMethod", "online: book here", "/varaa")],
  });
  const c = chooseChannel(online, { formOn: true });
  assert.equal(c.way, "none");
  assert.deepEqual(c.bookingLink, { url: `${site}/varaa`, sourceUrl: `${site}/varaa` });
  assert.match(c.reason, /nothing sent, nothing charged/);
});

test("unclaimed: the way comes from what was found (more cases in src/outreach/outreach.test.ts)", () => {
  assert.equal(chooseChannel(door({ status: "unclaimed" })).way, "call");
  assert.equal(chooseChannel({ ...formOnly, status: "unclaimed" }).way, "form");
  assert.equal(chooseChannel(door({ status: "unclaimed", bookingMethod: "unknown", phone: undefined, facts: [] })).way, "none");
  assert.equal(chooseChannel(door({ status: "unclaimed", bookingMethod: "online" })).way, "none");
  assert.equal(reachLine(door({ status: "unclaimed" })), "Requests reach this business by: call");
});

test("paused and off doors send nothing", () => {
  assert.equal(chooseChannel(door({ status: "paused" })).way, "none");
  assert.equal(chooseChannel(door({ status: "off" })).way, "none");
});

const booking = { id: "bk-1", doorId: base.id } as Booking;
const named = (name: string, fail = false): OwnerChannel => ({
  async send() {
    if (fail) throw new Error("captcha");
    return { ref: name };
  },
});

test("routed channel sends by the chosen way and logs the reason", async () => {
  const store = new FakeStore();
  const channel = createRoutedChannel({
    store,
    link: named("link"),
    call: named("call"),
    form: named("form"),
    options: () => ({ formOn: true }),
  });
  assert.equal((await channel.send(door({ reachBy: "call" }), booking)).ref, "call");
  assert.equal((await channel.send(door({ reachBy: "link" }), booking)).ref, "link");
  assert.equal((await channel.send(formOnly, booking)).ref, "form");
  const texts = (await store.listLog()).map((e) => e.text);
  assert.ok(texts.includes("Request reaches Putki Virtanen by call: phone found on /yhteystiedot, owner chose call"));
  assert.ok(texts.some((t) => t.startsWith("Request reaches Putki Virtanen by form: web form found on /tarjouspyynto")));
});

test("routed channel falls back to the confirm page when the form fails or is not running", async () => {
  const store = new FakeStore();
  const failing = createRoutedChannel({
    store,
    link: named("link"),
    form: named("form", true),
    options: () => ({ formOn: true }),
  });
  assert.equal((await failing.send(formOnly, booking)).ref, "link");
  const missing = createRoutedChannel({ store, link: named("link") });
  assert.equal((await missing.send(door({ reachBy: "call" }), booking)).ref, "link");
  const texts = (await store.listLog()).map((e) => e.text);
  assert.ok(texts.some((t) => t.includes("captcha") && t.includes("confirm page used instead")));
  assert.ok(texts.some((t) => t.includes("call is not running")));
});

test("routed channel sends nothing for unreachable and online doors", async () => {
  const store = new FakeStore();
  let sent = 0;
  const count: OwnerChannel = { send: async () => ({ ref: String(++sent) }) };
  const channel = createRoutedChannel({ store, link: count, call: count, form: count });
  await assert.rejects(
    channel.send(door({ status: "unclaimed", bookingMethod: "unknown", phone: undefined, facts: [] }), booking),
    /nothing sent/,
  );
  await assert.rejects(channel.send(door({ bookingMethod: "online" }), booking), /nothing sent/);
  assert.equal(sent, 0);
  assert.equal((await store.listLog()).length, 2);
});
