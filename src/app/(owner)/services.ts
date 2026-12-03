import { connection } from "next/server";
import { fakes } from "@/fakes/instances";

export async function services() {
  await connection();
  return { store: fakes.store, wallet: fakes.wallet, channel: fakes.channel };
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
