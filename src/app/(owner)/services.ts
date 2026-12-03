import { connection } from "next/server";
import { getServices } from "@/services";
import { createBookingFlow } from "@/flow/booking-flow";

export async function services() {
  await connection();
  const { store, wallet, channel, reader } = getServices();
  return { store, wallet, flow: createBookingFlow({ store, wallet, channel, reader }) };
}

export function formatWhen(iso: string) {
  // A time without an offset is already Finnish local time (the guest said "9:00"): show it as written.
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  if (!hasOffset) {
    return new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(new Date(`${iso.length === 16 ? `${iso}:00` : iso}Z`));
  }
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Helsinki",
  }).format(new Date(iso));
}
