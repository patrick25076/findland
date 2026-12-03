// Proof for task a1: one booking through every state on the fakes, then a refusal on an empty wallet.
// Run: pnpm dlx tsx src/fakes/demo-run.ts
import { randomUUID } from "node:crypto";
import { BookingSchema, type Booking, type BookingStatus } from "@/contracts/booking";
import { BookingRequestSchema } from "@/contracts/booking-request";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeOwnerChannel } from "@/fakes/fake-owner-channel";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { HUSKY_FARM_ID } from "@/fakes/husky-farm";

const store = new FakeStore();
const wallet = new FakeWallet(1);
const channel = new FakeOwnerChannel();
const reader = new FakeAnswerReader();

async function move(b: Booking, status: BookingStatus, extra: Partial<Booking> = {}) {
  const next = BookingSchema.parse({ ...b, ...extra, status, updatedAt: new Date().toISOString() });
  await store.saveBooking(next);
  await store.log({ kind: "booking", doorId: next.doorId, bookingId: next.id, text: status });
  const w = await wallet.balance(next.doorId);
  console.log(`${next.id.slice(0, 8)}  ${status.padEnd(13)} wallet ${w.credits} credits, ${w.held} held`);
  return next;
}

async function request(guestName: string) {
  const req = BookingRequestSchema.parse({
    doorId: HUSKY_FARM_ID,
    what: "Husky safari, 2 hours",
    when: "2026-12-04T10:00:00+02:00",
    partySize: 2,
    guestName,
  });
  const now = new Date().toISOString();
  let b = await move(
    { id: randomUUID(), doorId: req.doorId, request: req, status: "requested", createdAt: now, updatedAt: now },
    "requested",
  );
  const w = await wallet.balance(b.doorId);
  if (w.credits - w.held <= 0) return move(b, "refused", { refusedReason: "wallet empty" });

  const door = await store.getDoor(b.doorId);
  if (!door) throw new Error("door missing");
  await channel.send(door, b);
  b = await move(b, "sent_to_owner");

  const answer = await reader.read("Yes, that works for us", b.request);
  if (answer.kind !== "yes") return move(b, answer.kind === "no" ? "declined" : "counter_offer", { ownerAnswer: answer });
  const held = await wallet.hold(b.doorId, b.id);
  if (!held.ok) return move(b, "refused", { refusedReason: "wallet empty" });
  b = await move(b, "confirmed", { ownerAnswer: answer });
  b = await move(b, "in_window", { windowEndsAt: new Date(Date.now() + 20_000).toISOString() });

  const first = await wallet.charge(b.doorId, b.id);
  const again = await wallet.charge(b.doorId, b.id);
  if (!again.alreadyCharged) throw new Error("charged twice");
  return move(b, "charged", { chargeId: first.chargeId });
}

async function main() {
  const ok = await request("Anna");
  const refused = await request("Ben");
  console.log(`\nfirst: ${ok.status}, second: ${refused.status} (${refused.refusedReason})`);
  console.log(`owner messages sent: ${channel.sent.length}, log events: ${(await store.listLog()).length}`);
  if (ok.status !== "charged" || refused.status !== "refused") process.exit(1);
}

main();
