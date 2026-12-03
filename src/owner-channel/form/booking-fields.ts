import type { Booking } from "@/contracts/booking";

export const FORM_KEYS = ["name", "service", "date", "time", "party_size", "message"] as const;
export type FormKey = (typeof FORM_KEYS)[number];
export type FormValues = Record<FormKey, string>;

// Every value typed into a business's form comes from here, from the booking. Never from a model.
export function formValues(booking: Booking, appUrl = process.env.APP_URL ?? "https://findland.app"): FormValues {
  const r = booking.request;
  const date = r.when.slice(0, 10);
  const time = r.when.slice(11, 16);
  const people = r.partySize === 1 ? "1 person" : `${r.partySize} people`;
  return {
    name: r.guestName,
    service: r.what,
    date,
    time,
    party_size: String(r.partySize),
    message:
      `Sent by an AI assistant (Findland) on behalf of ${r.guestName}. ` +
      `Request: ${r.what}, ${date} at ${time}, ${people}. ` +
      `Answer yes, no or another time here: ${appUrl.replace(/\/+$/, "")}/r/${booking.id}`,
  };
}
