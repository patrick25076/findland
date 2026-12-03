import type { Door } from "@/contracts/door";
import type { Wallet } from "@/contracts/wallet";
import { chooseChannel } from "@/owner-channel/router/choose-channel";
import { freeBookingsLeft } from "@/outreach/free-bookings";

export type ReachWay = "online" | "call" | "form" | "email";

type Found = Pick<Door, "bookingMethod" | "phone" | "email">;

// How a business can be reached, from what Keenable found on its own site.
// "online" is its own booking system: assistants get that link and we send nothing.
export function reachWays(door: Found): ReachWay[] {
  const ways: ReachWay[] = [];
  if (door.bookingMethod === "online") ways.push("online");
  if (door.phone) ways.push("call");
  if (door.bookingMethod === "form") ways.push("form");
  if (door.email) ways.push("email");
  return ways;
}

export const isReachable = (door: Found) => reachWays(door).length > 0;

// The way a request for this business goes: call or form, its own online link, or nothing yet
// (email only, since sending email is not built, or no contact found).
export function bookedBy(door: Door): "call" | "form" | "link" | "online" | "none" {
  const choice = chooseChannel(door);
  if (choice.way !== "none") return choice.way;
  return choice.bookingLink ? "online" : "none";
}

// Can an assistant send a booking request now? Reachable, and either free bookings are left
// (unclaimed) or the business is claimed and its wallet has credits.
export function canBook(door: Door, wallet?: Pick<Wallet, "credits" | "held">): boolean {
  if (door.status === "off" || door.status === "paused") return false;
  if (chooseChannel(door).way === "none") return false;
  if (door.status === "unclaimed") return freeBookingsLeft(door) > 0;
  return wallet ? wallet.credits - wallet.held > 0 : false;
}
