// Run: pnpm dlx tsx --test src/safety/leaks.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { LiveState } from "@/app/live/live-state";
import { publicLiveState } from "./live-redact";
import { SECRET_REMOVED, anyText, guardAnswer, outsideText } from "./untrusted";

const BOOKING_ID = "bc576579-743f-47b4-bff5-31fc6cdfcdd6";

function state(): LiveState {
  return {
    now: "2026-12-04T10:00:00.000Z",
    town: "Rovaniemi",
    centre: [66.5, 25.7],
    dots: [{ id: "door-demo-husky", name: "Hankikoira Husky Farm", lat: 66.5, lng: 25.7, bookable: true, activity: "waiting" }],
    focus: {
      door: { id: "door-demo-husky", name: "Hankikoira Husky Farm", ownerContact: "+358 40 000 0000" } as never,
      wallet: { doorId: "door-demo-husky", credits: 30, held: 3 } as never,
      booking: {
        id: BOOKING_ID,
        doorId: "door-demo-husky",
        request: { doorId: "door-demo-husky", what: "a two hour husky safari", when: "2026-12-05T11:00", partySize: 2, guestName: "Anna Virtanen", idempotencyKey: "fl-cc49c4a9" },
        status: "in_window",
        createdAt: "2026-12-04T09:00:00.000Z",
        updatedAt: "2026-12-04T09:01:00.000Z",
        ownerAnswer: { kind: "yes", said: "Yes, Anna Virtanen at eleven is fine, my mobile is 040 1234567" },
        windowEndsAt: "2026-12-04T10:00:30.000Z",
        transcript: "Assistant: hello. Owner: yes.",
        chargeId: "ch_secret",
      } as never,
    },
    form: {
      bookingId: BOOKING_ID,
      doorName: "Koski Sauna Repair",
      status: "running",
      startedAt: "2026-12-04T09:59:00.000Z",
      liveUrl: "https://machine-123.boat.example/desktop?token=abc",
      before: `/api/form/shot?bookingId=${BOOKING_ID}&kind=before`,
      after: `/api/form/shot?bookingId=${BOOKING_ID}&kind=after`,
    },
    log: [
      { at: "2026-12-04T09:59:00.000Z", kind: "tool_call", text: 'An assistant searched: "husky for my wife Maria, we stay at hotel X room 12" in Rovaniemi · Hankikoira Husky Farm', count: 1 },
      { at: "2026-12-04T09:58:00.000Z", kind: "booking", text: "New booking request: a two hour husky safari, Sat 11:00, 2 people, Anna Virtanen · Hankikoira Husky Farm", count: 1 },
      { at: "2026-12-04T09:57:00.000Z", kind: "owner", text: "The owner said: yes, Anna Virtanen at eleven", count: 1 },
      { at: "2026-12-04T09:56:00.000Z", kind: "wallet", text: "Booking fee held until the cancel window ends · Hankikoira Husky Farm", count: 1 },
      { at: "2026-12-04T09:55:00.000Z", kind: "tool_call", text: "aurora_outlook", count: 4 },
    ],
  };
}

test("a visitor of /live without the stage key gets no name, booking id, call text, owner contact or browser address", () => {
  const out = publicLiveState(state());
  const text = JSON.stringify(out);
  for (const secret of [BOOKING_ID, "Virtanen", "Anna", "Maria", "room 12", "040 1234567", "+358 40 000 0000", "fl-cc49c4a9", "boat.example", "token=abc", "ch_secret", "Assistant: hello", "api/form/shot"]) {
    assert.ok(!text.includes(secret), `still there: ${secret}`);
  }
  // What the screen needs is still there.
  assert.equal(out.focus?.booking?.request.guestName, "A.");
  assert.equal(out.focus?.booking?.status, "in_window");
  assert.equal(out.focus?.booking?.request.what, "a two hour husky safari");
  assert.equal(out.focus?.booking?.windowEndsAt, "2026-12-04T10:00:30.000Z");
  assert.equal(out.focus?.wallet.credits, 30);
  assert.equal(out.form?.status, "running");
  assert.deepEqual(
    out.log.map((l) => l.text),
    ["An assistant searched · Hankikoira Husky Farm", "New booking request · Hankikoira Husky Farm", "Booking fee held until the cancel window ends · Hankikoira Husky Farm", "aurora_outlook"],
  );
  assert.equal(out.dots.length, 1);
});

test("the same booking always gets the same hidden id, and it is not the real one", () => {
  const a = publicLiveState(state()).focus?.booking?.id;
  assert.equal(a, publicLiveState(state()).focus?.booking?.id);
  assert.match(a ?? "", /^hidden-[0-9a-f]{12}$/);
});

test("the live state route trims for everyone without the stage key, and the form inbox list asks for it", () => {
  assert.match(readFileSync("src/app/live/state/route.ts", "utf8"), /stageAllowedRequest\(req\) \? state : publicLiveState\(state\)/);
  assert.match(readFileSync("src/app/hankikoira-husky-farm/received/route.ts", "utf8"), /export async function GET\(req: Request\) \{\s*\/\/[^\n]*\n\s*if \(!stageAllowedRequest\(req\)\)/);
});

test("text shaped like one of our keys never leaves in a tool answer", () => {
  const keys = [
    "creem_test_4f9a8b7c6d5e4f3a2b1c",
    "creem_9a8b7c6d5e4f3a2b1c0d9e8f",
    "whsec_abcdefghijklmnop1234",
    "sk-ant-api03-abcdefghijklmnopqrstuvwx",
    "sk-proj-abcdefghijklmnopqrstuvwxyz012345",
    "re_abcdefghijklmnopqrstuvwx",
    "AIzaSyA1234567890abcdefghijklmnopqrstuv",
    "Bearer abcdefghijklmnopqrstuvwxyz0123456789",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6.eyJzdWIiOiIxMjM0NTY3ODkw.SflKxwRJSMeKKF2QT4fwpM",
  ];
  for (const key of keys) {
    assert.ok(!anyText(`upstream said: ${key} is invalid`).text.includes(key.slice(8)), key.slice(0, 8));
    assert.ok(outsideText(`token ${key}`).text.includes(SECRET_REMOVED), key.slice(0, 8));
  }
  const out = JSON.stringify(guardAnswer({ error: "creem GET failed", detail: { note: `x-api-key creem_test_4f9a8b7c6d5e4f3a2b1c` }, nextStep: "Try again." }));
  assert.ok(!out.includes("4f9a8b7c6d5e"));
  // Ordinary words that only start like a key stay.
  for (const fine of ["creem_test mode is on", "Bearer of good news", "re_entry is allowed", "sk-8 skis for hire"]) assert.equal(anyText(fine).text, fine);
});

test("a tool that throws gives a plain sentence, and the reason goes to our log only", () => {
  const route = readFileSync("src/app/api/mcp/route.ts", "utf8");
  assert.ok(!/text: `Error: \$\{msg\}`/.test(route), "the raw error text is back in the answer");
  assert.match(route, /Something went wrong on our side/);
});
