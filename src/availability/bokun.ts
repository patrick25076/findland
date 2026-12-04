import { z } from "zod";
import type { AvailabilityTime } from "@/contracts/availability";
import type { BokunOperator as Operator, Product } from "@/availability/operators";

// Bokun: the booking widget on the operator's own site loads a month of availability from a public address
// that needs no key. We call exactly those two addresses, read only: the tour, then the month.
// We never call the cart, checkout or any address that holds seats.

const HOST = "widgets.bokun.io";
const TIMEOUT_MS = 6_000;
export const USER_AGENT = "FindlandBot/0.1 (+https://findland.app; read only availability check)";

const money = z.object({ amount: z.number(), currency: z.string() });
const RatePrice = z.object({
  rateId: z.number(),
  priceDetails: money.optional(),
  priceByPricingCategory: z.array(z.object({ pricingCategoryId: z.number(), categoryPrice: z.string().optional() })).default([]),
});
const Slot = z.object({
  activityAvailability: z.object({
    startTime: z.string().nullable().optional(),
    availabilityStatus: z.string().optional(),
    minParticipants: z.number().optional(),
    minParticipantsToBookNow: z.number().optional(),
  }),
  availabilityCount: z.number().optional(),
  closed: z.boolean().optional(),
});
const Day = z.object({
  dateObj: z.number(),
  activityAvailabilityStatus: z.string(),
  totalPriceByRate: z.array(RatePrice).default([]),
  availabilities: z.array(Slot).default([]),
});
const Calendar = z.object({ calendar: z.object({ weeks: z.array(z.object({ days: z.array(Day) })) }) });
const Activity = z.object({
  activity: z.object({
    id: z.number(),
    title: z.string(),
    durationText: z.string().nullable().optional(),
    capacityType: z.string().optional(),
    defaultRateId: z.number().nullable().optional(),
    rates: z.array(z.object({ id: z.number(), title: z.string().optional(), minPerBooking: z.number().optional(), maxPerBooking: z.number().optional() })).default([]),
    pricingCategories: z
      .array(z.object({ id: z.number(), title: z.string().optional(), ticketCategory: z.string().optional(), defaultCategory: z.boolean().optional(), fullTitle: z.string().optional() }))
      .default([]),
  }),
});

export type BokunDeps = {
  fetch: typeof fetch;
  /** Waits for this site's turn: one request every 2 seconds. */
  gate(site: string): Promise<unknown>;
  /** Milliseconds left for this answer, when the caller keeps a clock. */
  timeLeft?(): number;
  /** Keeps a tour's fixed facts (ticket types, rates) for a day, so the next read is one request. */
  cache?: { getCached(key: string): Promise<string | null>; setCached(key: string, value: string, seconds: number): Promise<void> };
};

export type BokunRead = {
  offer: { id: string; name: string; duration?: string };
  available: boolean | null;
  times: AvailabilityTime[];
  pricePerPerson?: number;
  total?: number;
  currency?: string;
  priceNote?: string;
  otherFreeDates: string[];
  /** Every day their calendar showed, with the times that have room. */
  days?: { date: string; times: string[]; total?: number; open?: boolean }[];
  sourceUrl: string;
  bookingUrl: string;
  bookingUrlOpens?: string;
  note: string;
};

/** The operator's own Bokun booking page for one tour. */
export const bokunPage = (op: Pick<Operator, "channel">, productId: number) =>
  `https://${HOST}/online-sales/${op.channel}/experience/${productId}`;

async function call<T>(deps: BokunDeps, what: string, url: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  await deps.gate(HOST);
  const t = Date.now();
  let outcome = "error";
  try {
    const res = await deps.fetch(url, {
      method: body ? "POST" : "GET",
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      outcome = `error ${res.status}`;
      throw new Error(`their booking system answered ${res.status}`);
    }
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) {
      outcome = "error shape";
      throw new Error("their booking system answered in a form we could not read");
    }
    outcome = "ok";
    return parsed.data;
  } finally {
    console.log(`[availability] bokun ${what} ${Date.now() - t}ms ${outcome}`);
  }
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const euros = (s?: string) => {
  const m = s?.replace(/[^\d.,]/g, "").replace(/,(?=\d{3})/g, "");
  const n = m ? Number(m.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

const adultOf = (activity: z.infer<typeof Activity>["activity"]) =>
  activity.pricingCategories.find((c) => c.defaultCategory) ?? activity.pricingCategories.find((c) => c.ticketCategory === "ADULT") ?? activity.pricingCategories[0];

export async function readBokun(op: Operator, product: Product, date: string, people: number, deps: BokunDeps): Promise<BokunRead> {
  const base = `https://${HOST}/widgets/${op.channel}`;
  const key = `avail:tour:${op.channel}:${product.id}`;
  let tour: z.infer<typeof Activity> | null = null;
  const kept: unknown = await deps.cache?.getCached(key).catch(() => null);
  if (kept) {
    try {
      const parsed = Activity.safeParse(typeof kept === "string" ? JSON.parse(kept) : kept);
      if (parsed.success) tour = parsed.data;
    } catch {}
  }
  if (!tour) {
    tour = await call(deps, `tour ${product.id}`, `${base}/activity/${product.id}?availabilityRequired=1&currency=EUR&lang=en_GB`, Activity);
    await deps.cache?.setCached(key, JSON.stringify(tour), 24 * 3600).catch(() => {});
  }
  const adult = adultOf(tour.activity);
  const [year, month] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
  const cal = await call(
    deps,
    `month ${product.id} ${year}-${month}`,
    `${base}/activity/${product.id}/${year}/${month}?currency=EUR&lang=en_GB`,
    Calendar,
    { pricingCategories: adult ? [{ id: adult.id, quantity: people }] : [] },
  );
  return summarizeBokun(op, product, date, people, tour, cal);
}

/** The same summary from the two answers a browser saw the operator's page load. Null when they are not in the known form. */
export function summarizeBokunRaw(op: Operator, product: Product, date: string, people: number, tourJson: unknown, monthJson: unknown): BokunRead | null {
  const tour = Activity.safeParse(tourJson);
  const cal = Calendar.safeParse(monthJson);
  return tour.success && cal.success ? summarizeBokun(op, product, date, people, tour.data, cal.data) : null;
}

function summarizeBokun(op: Operator, product: Product, date: string, people: number, tour: z.infer<typeof Activity>, cal: z.infer<typeof Calendar>): BokunRead {
  const { activity } = tour;
  const { calendar } = cal;
  const adult = adultOf(activity);
  const days = calendar.weeks.flatMap((w) => w.days);
  const day = days.find((d) => isoDay(d.dateObj) === date);
  const limited = activity.capacityType === "LIMITED";
  const fits = (s: z.infer<typeof Slot>) =>
    !s.closed && s.activityAvailability.availabilityStatus === "AVAILABLE" && (!limited || (s.availabilityCount ?? 0) >= people);
  const times: AvailabilityTime[] = (day?.availabilities ?? [])
    .map((s) => {
      const free = fits(s);
      const min = Math.max(s.activityAvailability.minParticipantsToBookNow ?? 1, s.activityAvailability.availabilityStatus === "NOT_ENOUGH_PAX" ? (s.activityAvailability.minParticipants ?? 1) : 1);
      const seats = limited ? s.availabilityCount : undefined;
      const note = s.closed
        ? "closed"
        : s.activityAvailability.availabilityStatus === "NOT_ENOUGH_PAX" && people < min
          ? `needs at least ${min} people`
        : !free && seats !== undefined && seats > 0 && seats < people
          ? `only ${seats} left`
          : !free
            ? "sold out"
            : people < min
              ? `needs at least ${min} people`
              : undefined;
      return { time: s.activityAvailability.startTime ?? "any time", free: free && people >= min, seatsLeft: seats, note };
    })
    .sort((a, b) => a.time.localeCompare(b.time));
  const available = times.some((t) => t.free);

  const rate = day?.totalPriceByRate.find((r) => r.rateId === activity.defaultRateId) ?? day?.totalPriceByRate[0];
  const total = rate?.priceDetails?.amount;
  const perPerson = euros(rate?.priceByPricingCategory.find((c) => c.pricingCategoryId === adult?.id)?.categoryPrice) ?? (total !== undefined ? Math.round((total / people) * 100) / 100 : undefined);
  const rateTitle = activity.rates.find((r) => r.id === rate?.rateId)?.title;
  const maxPer = activity.rates.find((r) => r.id === (rate?.rateId ?? activity.defaultRateId))?.maxPerBooking;
  const priceNote =
    total === undefined
      ? undefined
      : [
          `Price for ${people} x ${adult?.fullTitle ?? adult?.title ?? "adult"}`,
          rateTitle ? `rate "${rateTitle}"` : "",
          activity.pricingCategories.length > 1 ? `Other ticket types on their page: ${activity.pricingCategories.filter((c) => c.id !== adult?.id).map((c) => c.fullTitle ?? c.title).join(", ")}` : "",
          (day?.totalPriceByRate.length ?? 0) > 1 ? "Their page has more than one rate, this is the default one" : "",
        ]
          .filter(Boolean)
          .join(". ");

  const otherFreeDates = available
    ? []
    : days
        .filter((d) => isoDay(d.dateObj) !== date && d.availabilities.some(fits))
        .map((d) => isoDay(d.dateObj))
        .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(date)) - Math.abs(Date.parse(b) - Date.parse(date)))
        .slice(0, 5)
        .sort();

  const roomAt = (s: z.infer<typeof Slot>) => fits(s) && people >= (s.activityAvailability.minParticipantsToBookNow ?? 1);
  const daysSeen = days.map((d) => {
    const r = d.totalPriceByRate.find((x) => x.rateId === activity.defaultRateId) ?? d.totalPriceByRate[0];
    return {
      date: isoDay(d.dateObj),
      times: d.availabilities.filter(roomAt).map((s) => s.activityAvailability.startTime ?? "any time").sort(),
      total: r?.priceDetails?.amount,
    };
  });
  const freeTimes = times.filter((t) => t.free).map((t) => t.time);
  let note: string;
  if (!day) note = `Their calendar does not show ${date}.`;
  else if (available) note = `Free on ${date} for ${people}: ${freeTimes.join(", ")}.`;
  else if (maxPer && people > maxPer) note = `Not bookable online for ${people}: their page takes at most ${maxPer} per booking.`;
  else if (times.length > 0)
    note = `Not bookable for ${people} on ${date}. ${times.slice(0, 4).map((t) => `${t.time}: ${t.note ?? "not free"}`).join(", ")}${times.length > 4 ? ` and ${times.length - 4} more times` : ""}.`;
  else note = `Not bookable online on ${date}: their calendar shows nothing on sale that day. It does not say if that means sold out, closed or not running.`;
  if (!available && otherFreeDates.length) note += ` Free the same month: ${otherFreeDates.join(", ")}.`;
  else if (!available && day) note += ` No other day that month has room for ${people} either.`;

  return {
    offer: { id: String(activity.id), name: activity.title.trim(), duration: activity.durationText ?? undefined },
    available,
    times,
    pricePerPerson: perPerson,
    total,
    currency: rate?.priceDetails?.currency,
    priceNote,
    otherFreeDates,
    days: daysSeen,
    sourceUrl: bokunPage(op, product.id),
    bookingUrl: bokunPage(op, product.id),
    note,
  };
}
