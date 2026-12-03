import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerAnswer } from "@/contracts/owner-answer";

const TIME_ZONE = "Europe/Helsinki";

function asDate(iso: string): Date {
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  return new Date(hasOffset ? iso : `${iso}+02:00`);
}

// "Friday 4 December at 9 AM": written so a speech voice reads it the way a person would say it.
export function sayWhen(iso: string): string {
  const date = asDate(iso);
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TIME_ZONE,
  }).format(date);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIME_ZONE,
  })
    .format(date)
    .replace(":00", "");
  return `${day} at ${time}`;
}

// "Koski Plumbing (Findland demo business)" is spoken as "Koski Plumbing".
export function spokenName(door: Door): string {
  return door.name.replace(/\s*\([^)]*\)/g, "").trim() || door.name;
}

// First sentence says it is an AI (EU AI Act) and who it calls for. Then exactly one question.
export function openingLines(door: Door, booking: Booking): string[] {
  const r = booking.request;
  const people = r.partySize === 1 ? "1 person" : `${r.partySize} people`;
  return [
    `Hello, this is an AI assistant calling ${spokenName(door)} on behalf of a customer, through Findland.`,
    `Can you take ${r.what} for ${people} on ${sayWhen(r.when)}?`,
  ];
}

export function retryLine(booking: Booking): string {
  return `Sorry, I did not catch that. Can you take the booking on ${sayWhen(booking.request.when)}? You can say yes, no, or another time.`;
}

export function closingLine(answer: OwnerAnswer): string {
  if (answer.kind === "yes") return "Great. I will tell the customer it is confirmed. Thank you, goodbye.";
  if (answer.kind === "no") return "Understood. I will tell the customer you cannot take it. Thank you, goodbye.";
  if (!answer.otherTime) return "I will tell the customer you offered another time. Thank you, goodbye.";
  return `You offered ${sayWhen(answer.otherTime)} instead. I will pass that on to the customer. Thank you, goodbye.`;
}
