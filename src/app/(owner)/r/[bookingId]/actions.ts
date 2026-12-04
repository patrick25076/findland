"use server";

import { refresh } from "next/cache";
import type { OwnerAnswer } from "@/contracts/owner-answer";
import { FlowError } from "@/flow/booking-flow";
import { services } from "../../services";
import { requireStageAction } from "@/safety/stage-gate";
import { withHelsinkiOffset } from "@/time/helsinki";

async function answer(formData: FormData, ownerAnswer: OwnerAnswer) {
  await requireStageAction();
  const { flow } = await services();
  try {
    await flow.answer(String(formData.get("bookingId")), ownerAnswer);
  } catch (e) {
    if (!(e instanceof FlowError && e.code === "bad_state")) throw e;
  }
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
  // The owner types Finnish time: UTC+2 in winter, UTC+3 in summer, read for that date.
  const otherTime = raw.length === 16 ? withHelsinkiOffset(raw) : raw;
  await answer(formData, { kind: "other_time", otherTime, readBy: "confirm page" });
}
