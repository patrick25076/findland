import { BookingSchema, type Booking } from "@/contracts/booking";
import { DoorSchema, type Door } from "@/contracts/door";
import { LogEventSchema, type LogEvent } from "@/contracts/log-event";
import type { Store } from "@/contracts/store";
import type { RedisClient } from "@/store/redis-client";

const P = "findland:";
const K = {
  door: (id: string) => `${P}door:${id}`,
  doors: `${P}doors`,
  booking: (id: string) => `${P}booking:${id}`,
  bookings: `${P}bookings`,
  doorBookings: (doorId: string) => `${P}bookings:door:${doorId}`,
  log: `${P}log`,
  seen: (key: string) => `${P}seen:${key}`,
  cache: (key: string) => `${P}cache:${key}`,
};

const LOG_KEEP = 2000;
const SEEN_DAYS = 30;

export class RedisStore implements Store {
  private seeded?: Promise<void>;

  constructor(
    private r: RedisClient,
    private seedDoors: Door[] = [],
    private label = "redis",
  ) {}

  // Seed doors are written only if missing, so a paused or edited demo door is never reset.
  private ready(): Promise<void> {
    return (this.seeded ??= Promise.all(
      this.seedDoors.map(async (d) => {
        if (await this.r.set(K.door(d.id), JSON.stringify(d), { nx: true })) await this.r.sadd(K.doors, d.id);
      }),
    ).then(() => undefined));
  }

  private async timed<T>(what: string, fn: () => Promise<T>): Promise<T> {
    const t0 = Date.now();
    try {
      const out = await fn();
      console.log(`store ${this.label} ${what} ${Date.now() - t0}ms ok`);
      return out;
    } catch (e) {
      console.log(`store ${this.label} ${what} ${Date.now() - t0}ms error ${e instanceof Error ? e.message : e}`);
      throw e;
    }
  }

  getDoor(id: string) {
    return this.timed("getDoor", async () => {
      await this.ready();
      const raw = await this.r.get(K.door(id));
      return raw ? DoorSchema.parse(JSON.parse(raw)) : null;
    });
  }

  saveDoor(door: Door) {
    return this.timed("saveDoor", async () => {
      await this.ready();
      const d = DoorSchema.parse(door);
      await this.r.set(K.door(d.id), JSON.stringify(d));
      await this.r.sadd(K.doors, d.id);
    });
  }

  listDoors() {
    return this.timed("listDoors", async () => {
      await this.ready();
      const ids = await this.r.smembers(K.doors);
      const raws = await this.r.mget(ids.map(K.door));
      return raws.filter((x): x is string => x !== null).map((x) => DoorSchema.parse(JSON.parse(x)));
    });
  }

  getBooking(id: string) {
    return this.timed("getBooking", async () => {
      const raw = await this.r.get(K.booking(id));
      return raw ? BookingSchema.parse(JSON.parse(raw)) : null;
    });
  }

  saveBooking(booking: Booking) {
    return this.timed("saveBooking", async () => {
      const b = BookingSchema.parse(booking);
      await this.r.set(K.booking(b.id), JSON.stringify(b));
      await Promise.all([this.r.sadd(K.bookings, b.id), this.r.sadd(K.doorBookings(b.doorId), b.id)]);
    });
  }

  listBookings(doorId?: string) {
    return this.timed("listBookings", async () => {
      const ids = await this.r.smembers(doorId ? K.doorBookings(doorId) : K.bookings);
      const raws = await this.r.mget(ids.map(K.booking));
      return raws
        .filter((x): x is string => x !== null)
        .map((x) => BookingSchema.parse(JSON.parse(x)))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }

  log(event: Omit<LogEvent, "at">) {
    return this.timed("log", async () => {
      const full = LogEventSchema.parse({ ...event, at: new Date().toISOString() });
      await this.r.rpush(K.log, JSON.stringify(full));
      await this.r.ltrim(K.log, -LOG_KEEP, -1);
      return full;
    });
  }

  listLog(limit = 100) {
    return this.timed("listLog", async () => {
      const raws = await this.r.lrange(K.log, -limit, -1);
      return raws.map((x) => LogEventSchema.parse(JSON.parse(x)));
    });
  }

  seen(key: string) {
    return this.timed("seen", async () => (await this.r.get(K.seen(key))) !== null);
  }

  // Short-lived values (a live search result). Never doors or bookings: those have no expiry.
  getCached(key: string) {
    return this.timed("getCached", () => this.r.get(K.cache(key)));
  }

  async setCached(key: string, value: string, seconds: number) {
    await this.timed("setCached", () => this.r.set(K.cache(key), value, { exSeconds: seconds }));
  }

  async markSeen(key: string) {
    await this.timed("markSeen", () => this.r.set(K.seen(key), "1", { exSeconds: SEEN_DAYS * 86400 }));
  }
}
