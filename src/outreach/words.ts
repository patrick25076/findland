import type { Door } from "@/contracts/door";
import { chooseChannel } from "@/owner-channel/router/choose-channel";
import { FREE_BOOKINGS, freeBookingsLeft } from "@/outreach/free-bookings";
import { isOurs, isRedirected } from "@/outreach/mode";

export type ReachWords = {
  // Green on the map: an assistant can book it now (a request can go out, or its own booking link is handed over).
  bookable: boolean;
  // One line for the card.
  status: string;
  // Only while unclaimed and reachable by call or form.
  free?: { left: number; of: number };
  // Set in demo mode for a real business.
  demo?: string;
};

// The card's words for how a business is reached. Built on the server, so the mode is read from the server's env.
export function reachWords(door: Door): ReachWords {
  // safe1, 4 December: a real business is never contacted. An assistant gets a booking plan for it.
  if (!isOurs(door)) {
    const direct = door.bookingMethod === "online" || door.bookingMethod === "form" || Boolean(door.phone || door.email);
    return {
      bookable: direct,
      status: direct
        ? "Booked directly with the business: assistants get a booking plan with its own booking page, phone or email. Findland does not contact it"
        : "Found. No booking page, phone or email is known yet",
    };
  }
  if (door.status === "off") return { bookable: false, status: "Claimed. Switched off by its owner" };
  if (door.status === "paused") return { bookable: false, status: "Claimed. Wallet empty, so requests are refused" };
  const choice = chooseChannel(door);
  if (choice.bookingLink || (door.bookingMethod === "online" && choice.way === "none")) {
    return { bookable: true, status: "Sells through its own online booking: assistants get that link, no fee" };
  }
  if (choice.way === "none") {
    const email = door.email && door.status === "unclaimed";
    return {
      bookable: false,
      status: email
        ? "Found. Email only, and sending by email is not built yet"
        : "Found. No phone or web form to reach it yet",
    };
  }
  const demo = isRedirected(door)
    ? `Demo mode: requests are answered by the Findland team, not sent to ${door.name}`
    : undefined;
  const by = choice.way === "call" ? "a phone call from our voice assistant" : choice.way === "form" ? "its own web form" : "a confirm link";
  if (door.status === "claimed") return { bookable: true, status: `Claimed. Can be booked by ${by}`, demo };
  const left = freeBookingsLeft(door);
  const free = { left, of: FREE_BOOKINGS };
  if (left <= 0) {
    return {
      bookable: false,
      status: `${FREE_BOOKINGS} free bookings used. Requests are held until the owner claims the profile and tops up`,
      free,
      demo,
    };
  }
  return {
    bookable: true,
    status: `Can be booked by ${by}. ${left} of ${FREE_BOOKINGS} free bookings left`,
    free,
    demo,
  };
}
