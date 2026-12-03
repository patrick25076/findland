"use server";

import { refresh } from "next/cache";
import { BookingSchema, type Booking } from "@/contracts/booking";
import { OwnerAnswerSchema, type OwnerAnswer } from "@/contracts/owner-answer";
import { services } from "../../services";

// Until the booking flow (task a2) is wired in, these moves run directly on the store and wallet.
async function answer(formData: FormData, ownerAnswer: OwnerAnswer) {
  const { store, wallet } = await services();
  const booking = await store.getBooking(String(formData.get("bookingId")));
  if (!booking) throw new Error("booking not found");
  if (booking.status !== "sent_to_owner" && booking.status !== "requested") return;

  let next: Booking;
  const base = { ...booking, ownerAnswer: OwnerAnswerSchema.parse(ownerAnswer), updatedAt: new Date().toISOString() };
  if (ownerAnswer.kind === "yes") {
    const held = await wallet.hold(booking.doorId, booking.id);
    next = held.ok ? { ...base, status: "confirmed" } : { ...base, status: "refused", refusedReason: "wallet empty" };
  } else {
    next = { ...base, status: ownerAnswer.kind === "no" ? "declined" : "counter_offer" };
  }
  await store.saveBooking(BookingSchema.parse(next));
  await store.log({
    kind: "owner",
    doorId: next.doorId,
    bookingId: next.id,
    text: `Owner answered ${ownerAnswer.kind}${ownerAnswer.otherTime ? ` (${ownerAnswer.otherTime})` : ""}: booking ${next.status}`,
  });
  refresh();
}

export async function confirmBooking(formData: FormData) {
  await answer(formData, { kind: "yes", readBy: "confirm page" });
}

export async function declineBooking(formData: FormData) {
  await answer(formData, { kind: "no", readBy: "confirm page" });
}

export async function offerOtherTime(formData: FormData) {
  const raw = String(formData.get("otherTime") ?? "");
  // The owner types Finnish time; December in Finland is UTC+2.
  const otherTime = raw.length === 16 ? `${raw}:00+02:00` : raw;
  await answer(formData, { kind: "other_time", otherTime, readBy: "confirm page" });
}
