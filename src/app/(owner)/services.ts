import { connection } from "next/server";
import { getServices } from "@/services";
import { createBookingFlow } from "@/flow/booking-flow";

export async function services() {
  await connection();
  const { store, wallet, channel, reader } = getServices();
  return { store, wallet, flow: createBookingFlow({ store, wallet, channel, reader }) };
}

export function formatWhen(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Helsinki",
  }).format(new Date(iso));
}
