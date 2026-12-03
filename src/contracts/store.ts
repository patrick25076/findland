import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { LogEvent } from "@/contracts/log-event";

export interface Store {
  getDoor(id: string): Promise<Door | null>;
  saveDoor(door: Door): Promise<void>;
  listDoors(): Promise<Door[]>;
  getBooking(id: string): Promise<Booking | null>;
  saveBooking(booking: Booking): Promise<void>;
  listBookings(doorId?: string): Promise<Booking[]>;
  log(event: Omit<LogEvent, "at">): Promise<LogEvent>;
  listLog(limit?: number): Promise<LogEvent[]>;
}
