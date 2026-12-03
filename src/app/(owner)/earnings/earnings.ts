import type { Booking, BookingStatus } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { PACK } from "@/creem/creem-wallet";

export const FEE_CENTS = Math.round(PACK.priceCents / PACK.credits);
const CONFIRMED: BookingStatus[] = ["confirmed", "in_window", "charged"];
const TIME_ZONE = "Europe/Helsinki";

export type Receipt = {
  booking: Booking;
  feeCents: number;
  feeState: "paid" | "held";
  source?: Fact;
};

export type Week = {
  from: Date;
  jobs: Receipt[];
  jobValueCents: number;
  jobsWithoutValue: number;
  feesCents: number;
};

// Monday 00:00 in Helsinki, as a UTC instant.
export function weekStart(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const local = Date.UTC(+get("year"), +get("month") - 1, +get("day"), +get("hour"), +get("minute"), +get("second"));
  const offsetMs = local - Math.floor(now.getTime() / 1000) * 1000;
  const back = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  const mondayLocal = Date.UTC(+get("year"), +get("month") - 1, +get("day") - back);
  return new Date(mondayLocal - offsetMs);
}

// The fact the booking rests on, as it was read before the booking was made: the offer it names, else how the
// business takes bookings, else the newest fact.
export function sourceFor(door: Door, b: Booking): Fact | undefined {
  const before = door.facts.filter((f) => f.readAt <= b.createdAt && /^https?:/.test(f.sourceUrl));
  const pool = before.length > 0 ? before : door.facts;
  const what = b.request.what.toLowerCase();
  const newest = (fs: Fact[]) => [...fs].sort((x, y) => y.readAt.localeCompare(x.readAt))[0];
  return (
    newest(pool.filter((f) => f.about === "offer" && f.value.toLowerCase().includes(what))) ??
    newest(pool.filter((f) => f.about === "offer" && what.includes(f.value.split(",")[0].toLowerCase()))) ??
    newest(pool.filter((f) => f.about === "bookingMethod")) ??
    newest(pool.filter((f) => f.about !== "logo" && f.about !== "image"))
  );
}

export function thisWeek(door: Door, bookings: Booking[], now = new Date()): Week {
  const from = weekStart(now);
  const jobs = bookings
    .filter((b) => b.doorId === door.id && CONFIRMED.includes(b.status) && new Date(b.createdAt) >= from)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map<Receipt>((b) => ({
      booking: b,
      feeCents: FEE_CENTS,
      feeState: b.status === "charged" ? "paid" : "held",
      source: sourceFor(door, b),
    }));
  return {
    from,
    jobs,
    jobValueCents: jobs.reduce((s, j) => s + (j.booking.jobValueCents ?? 0), 0),
    jobsWithoutValue: jobs.filter((j) => j.booking.jobValueCents === undefined).length,
    feesCents: jobs.filter((j) => j.feeState === "paid").reduce((s, j) => s + j.feeCents, 0),
  };
}

export function euro(cents: number): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(cents / 100);
}
