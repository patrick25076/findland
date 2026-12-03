import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerAnswer } from "@/contracts/owner-answer";

const TIME_ZONE = "Europe/Helsinki";

export function sayWhen(iso: string): string {
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const date = new Date(hasOffset ? iso : `${iso}+02:00`);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(date);
}

// First sentence says it is an AI (EU AI Act). The call asks exactly one question.
export function openingLines(door: Door, booking: Booking): string[] {
  const r = booking.request;
  const people = r.partySize === 1 ? "1 person" : `${r.partySize} people`;
  return [
    `Hello, this is an AI assistant calling for the booking door of ${door.name}.`,
    `A customer asks for: ${r.what}, for ${people}, on ${sayWhen(r.when)}.`,
    "Can you take it? You can say yes, no, or another time.",
  ];
}

export function retryLine(): string {
  return "Sorry, I did not catch that. Can you take the booking? Yes, no, or another time.";
}

export function closingLine(answer: OwnerAnswer): string {
  if (answer.kind === "yes") return "Thank you. The booking is confirmed and the customer will be told. Goodbye.";
  if (answer.kind === "no") return "Understood, I will tell the customer you cannot take it. Goodbye.";
  const when = answer.otherTime ? sayWhen(answer.otherTime) : "another time";
  return `Thank you. I will offer the customer ${when} instead. Goodbye.`;
}
