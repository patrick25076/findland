import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { LogEvent } from "@/contracts/log-event";
import type { Store } from "@/contracts/store";
import { huskyFarm } from "@/fakes/husky-farm";

export class FakeStore implements Store {
  private doors = new Map<string, Door>([[huskyFarm.id, structuredClone(huskyFarm)]]);
  private bookings = new Map<string, Booking>();
  private events: LogEvent[] = [];

  async getDoor(id: string) {
    const d = this.doors.get(id);
    return d ? structuredClone(d) : null;
  }

  async saveDoor(door: Door) {
    this.doors.set(door.id, structuredClone(door));
  }

  async listDoors() {
    return [...this.doors.values()].map((d) => structuredClone(d));
  }

  async getBooking(id: string) {
    const b = this.bookings.get(id);
    return b ? structuredClone(b) : null;
  }

  async saveBooking(booking: Booking) {
    this.bookings.set(booking.id, structuredClone(booking));
  }

  async listBookings(doorId?: string) {
    return [...this.bookings.values()]
      .filter((b) => !doorId || b.doorId === doorId)
      .map((b) => structuredClone(b));
  }

  async log(event: Omit<LogEvent, "at">) {
    const full = { ...event, at: new Date().toISOString() };
    this.events.push(full);
    return full;
  }

  async listLog(limit = 100) {
    return this.events.slice(-limit);
  }
}
