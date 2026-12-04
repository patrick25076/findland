"use server";

import { refresh } from "next/cache";
import { BookingSchema } from "@/contracts/booking";
import { services } from "../services";
import { requireStageAction } from "@/safety/stage-gate";

export async function setJobValue(formData: FormData) {
  await requireStageAction();
  const { store } = await services();
  const booking = await store.getBooking(String(formData.get("bookingId")));
  if (!booking) throw new Error("booking not found");
  const euros = Number(String(formData.get("euros") ?? "").replace(",", "."));
  if (!Number.isFinite(euros) || euros < 0) return;
  const jobValueCents = Math.round(euros * 100);
  await store.saveBooking(BookingSchema.parse({ ...booking, jobValueCents }));
  await store.log({
    kind: "owner",
    doorId: booking.doorId,
    bookingId: booking.id,
    text: `Owner set the job value to ${(jobValueCents / 100).toFixed(2)} EUR`,
  });
  refresh();
}
