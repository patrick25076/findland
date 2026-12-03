import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";

export interface OwnerChannel {
  // way: how the request really went. A channel that falls back to another one reports the one that was used.
  send(door: Door, booking: Booking): Promise<{ ref: string; way?: "link" | "call" | "form" }>;
}
