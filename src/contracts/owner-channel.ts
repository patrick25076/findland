import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";

export interface OwnerChannel {
  send(door: Door, booking: Booking): Promise<{ ref: string }>;
}
