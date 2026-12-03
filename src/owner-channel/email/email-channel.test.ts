// Run: pnpm dlx tsx --test src/owner-channel/email/email-channel.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import { huskyFarm } from "@/fakes/husky-farm";
import { emailConfig, whenLabel, withEmail } from "./email-channel";

const door = huskyFarm as Door;
const booking = {
  id: "bk_42",
  doorId: door.id,
  status: "sent_to_owner",
  request: { doorId: door.id, what: "Northern lights evening tour", when: "2026-12-04T21:00", partySize: 2, guestName: "Aino" },
} as unknown as Booking;
const config = { key: "test-key", to: "team@example.com", from: "FindLand <onboarding@resend.dev>", appUrl: "https://findland.app" };
const link: OwnerChannel = { send: async () => ({ ref: "link bk_42" }) };

test("email is off without both the key and the team's address", () => {
  assert.equal(emailConfig({ RESEND_API_KEY: "k" }), undefined);
  assert.equal(emailConfig({ OWNER_TEST_EMAIL: "a@b.c" }), undefined);
  assert.equal(emailConfig({ RESEND_API_KEY: "k", OWNER_TEST_EMAIL: "a@b.c" })?.appUrl, "https://findland.app");
});

test("the email goes only to the team's inbox, with the confirm link and one key per booking", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
  }) as unknown as typeof fetch;
  const sent = await withEmail(link, config, fetcher).send(door, booking);
  assert.equal(sent.ref, "link bk_42 + email em_1");
  assert.equal(calls.length, 1);
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(body.to, ["team@example.com"]);
  assert.match(body.subject, /Northern lights evening tour, Fri 4 Dec at 21:00, 2 people/);
  assert.match(body.text, /https:\/\/findland\.app\/r\/bk_42/);
  assert.equal((calls[0].init.headers as Record<string, string>)["Idempotency-Key"], "booking-bk_42");
});

test("an email that fails never fails the booking", async () => {
  const fetcher = (async () => new Response("down", { status: 500 })) as unknown as typeof fetch;
  const sent = await withEmail(link, config, fetcher).send(door, booking);
  assert.equal(sent.ref, "link bk_42");
});

test("without email the link channel is used as it is", () => {
  assert.equal(withEmail(link, undefined), link);
});

test("times read as the owner says them", () => {
  assert.equal(whenLabel("2026-12-04T21:00"), "Fri 4 Dec at 21:00");
  assert.equal(whenLabel("2026-12-04T19:00:00Z"), "Fri 4 Dec at 21:00");
});
