import { z } from "zod";
import { USER_AGENT, bokunPage } from "@/availability/bokun";
import { sharedLimitStore, takeDailyCheck, waitForSite, type LimitStore } from "@/availability/limits";
import { operatorFor } from "@/availability/operators";
import type { Availability, AvailabilityTime } from "@/contracts/availability";
import { addDays, finnish } from "@/atlas/net";

// The board: which tours run and have places on each of the next days, read ahead of time and kept in the
// shared store, so a plan does not wait for other people's booking systems.
// It reads the same two public addresses the operator's own booking widget loads (the tour, then a month),
// read only, through the same 2 second gate and the same daily cap as check_availability, and it has a
// smaller daily cap of its own so live checks always keep their share.

const HOST = "widgets.bokun.io";
const TIMEOUT_MS = 6_000;
const KEY = "atlas:board:v1";
const LOCK = "atlas:board:lock";
const STOP = "atlas:board:stopped";
export const BOARD_DAYS = 9;
/** A tour is read again when its last read is older than this. At night (00 to 06 in Finland) twice as long. */
export const BOARD_FRESH_MS = 150 * 60_000;
/** A plan does not use a read older than this. */
export const BOARD_MAX_AGE_MS = 6 * 3_600_000;
/** The board's own share of the day's reads of booking systems. */
export const BOARD_DAILY_CAP = 750;
const TOUR_FACTS_MS = 24 * 3_600_000;
const RETRY_FAILED_MS = 45 * 60_000;

const Activity = z.object({
  activity: z.object({
    id: z.number(),
    title: z.string(),
    durationText: z.string().nullable().optional(),
    capacityType: z.string().optional(),
    defaultRateId: z.number().nullable().optional(),
    rates: z.array(z.object({ id: z.number(), maxPerBooking: z.number().nullable().optional() })).default([]),
    pricingCategories: z
      .array(
        z.object({
          id: z.number(),
          title: z.string().optional(),
          fullTitle: z.string().optional(),
          ticketCategory: z.string().optional(),
          defaultCategory: z.boolean().optional(),
          ageQualified: z.boolean().optional(),
          minAge: z.number().nullable().optional(),
          maxAge: z.number().nullable().optional(),
        }),
      )
      .default([]),
  }),
});
const Calendar = z.object({
  calendar: z.object({
    weeks: z.array(
      z.object({
        days: z.array(
          z.object({
            dateObj: z.number(),
            totalPriceByRate: z
              .array(z.object({ rateId: z.number(), priceByPricingCategory: z.array(z.object({ pricingCategoryId: z.number(), categoryPrice: z.string().optional() })).default([]) }))
              .default([]),
            availabilities: z
              .array(
                z.object({
                  activityAvailability: z.object({
                    startTime: z.string().nullable().optional(),
                    availabilityStatus: z.string().optional(),
                    minParticipants: z.number().optional(),
                    minParticipantsToBookNow: z.number().optional(),
                  }),
                  availabilityCount: z.number().optional(),
                  closed: z.boolean().optional(),
                }),
              )
              .default([]),
          }),
        ),
      }),
    ),
  }),
});

export type TicketType = { id: number; title: string; type: string; byAge: boolean; minAge?: number; maxAge?: number };
/** One start time: t time, open on sale, s seats left (null when the tour has no seat count), m smallest group, w why not. */
type Slot = { t: string; open: boolean; s: number | null; m: number; w?: string };
export type BoardTour = {
  doorId: string;
  productId: number;
  title: string;
  duration?: string;
  readAt: string;
  factsReadAt: string;
  /** First and last day this read covers. A day inside with no entry has nothing on sale. */
  from: string;
  to: string;
  limited: boolean;
  maxPerBooking?: number;
  rateId?: number;
  adultId?: number;
  tickets: TicketType[];
  /** Per day: the price of one ticket of each type in euro, and the start times. */
  days: Record<string, { p: Record<string, number>; slots: Slot[] }>;
  failed?: string;
};
export type Board = { v: 1; passAt?: string; tours: Record<string, BoardTour> };
export type Wanted = { doorId: string; productId: number; title: string };
export const boardKey = (doorId: string, productId: number) => `${doorId}:${productId}`;

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const euros = (s?: string) => {
  const m = s?.replace(/[^\d.,]/g, "").replace(/,(?=\d{3})/g, "");
  const n = m ? Number(m.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export type BoardDeps = { fetch: typeof fetch; store: LimitStore; now: () => number; /** Waits for the site's turn: one request every 2 seconds. */ gate?: (site: string) => Promise<unknown> };
const defaults = (): BoardDeps => ({ fetch, store: sharedLimitStore(), now: () => Date.now() });

class Refused extends Error {}

async function call<T>(deps: BoardDeps, what: string, url: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  await (deps.gate ? deps.gate(HOST) : waitForSite(deps.store, HOST));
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
      if (res.status === 401 || res.status === 403 || res.status === 429) throw new Refused(`their booking system answered ${res.status}`);
      throw new Error(`their booking system answered ${res.status}`);
    }
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) {
      outcome = "error shape";
      throw new Error("an answer in a form we could not read");
    }
    outcome = "ok";
    return parsed.data;
  } finally {
    console.log(`[atlas] board ${what} ${Date.now() - t}ms ${outcome}`);
  }
}

/** The tour's facts and its calendar from the two answers of the booking system. */
export function boardTourFrom(w: Wanted, tourJson: unknown, monthJsons: unknown[], today: string, readAt: string, factsReadAt = readAt): BoardTour | null {
  const tour = Activity.safeParse(tourJson);
  const months = monthJsons.map((m) => Calendar.safeParse(m));
  if (!tour.success || months.some((m) => !m.success)) return null;
  const { activity } = tour.data;
  const tickets: TicketType[] = activity.pricingCategories.map((c) => ({
    id: c.id,
    title: (c.fullTitle ?? c.title ?? "ticket").trim(),
    type: c.ticketCategory ?? "OTHER",
    byAge: Boolean(c.ageQualified),
    minAge: c.ageQualified ? (c.minAge ?? undefined) : undefined,
    maxAge: c.ageQualified ? (c.maxAge ?? undefined) : undefined,
  }));
  const adult = activity.pricingCategories.find((c) => c.defaultCategory) ?? activity.pricingCategories.find((c) => c.ticketCategory === "ADULT") ?? activity.pricingCategories[0];
  const to = addDays(today, BOARD_DAYS - 1);
  const days: BoardTour["days"] = {};
  let seenTo = today;
  for (const m of months) {
    for (const day of m.data!.calendar.weeks.flatMap((x) => x.days)) {
      const date = isoDay(day.dateObj);
      if (date > seenTo) seenTo = date;
      if (date < today || date > to || day.availabilities.length === 0) continue;
      const rate = day.totalPriceByRate.find((r) => r.rateId === activity.defaultRateId) ?? day.totalPriceByRate[0];
      const p: Record<string, number> = {};
      for (const c of rate?.priceByPricingCategory ?? []) {
        const price = euros(c.categoryPrice);
        if (price !== undefined) p[String(c.pricingCategoryId)] = price;
      }
      days[date] = {
        p,
        slots: day.availabilities
          .map((s): Slot => {
            const status = s.activityAvailability.availabilityStatus;
            const seats = activity.capacityType === "LIMITED" ? (s.availabilityCount ?? 0) : null;
            // We ask for one ticket of each type. "Too many" then only means fewer seats than that: the seat count decides.
            const open = !s.closed && (status === "AVAILABLE" || (status === "TOO_MANY_PAX" && seats !== null && seats > 0));
            const m = Math.max(s.activityAvailability.minParticipantsToBookNow ?? 1, status === "NOT_ENOUGH_PAX" ? (s.activityAvailability.minParticipants ?? 1) : 1);
            return {
              t: s.activityAvailability.startTime ?? "any time",
              open,
              s: seats,
              m,
              w: s.closed ? "closed" : status === "NOT_ENOUGH_PAX" ? "few" : open ? undefined : "sold out",
            };
          })
          .sort((a, b) => a.t.localeCompare(b.t)),
      };
    }
  }
  const rate = activity.rates.find((r) => r.id === activity.defaultRateId) ?? activity.rates[0];
  return {
    doorId: w.doorId,
    productId: w.productId,
    title: activity.title.trim(),
    duration: activity.durationText ?? undefined,
    readAt,
    factsReadAt,
    from: today,
    to: seenTo < to ? seenTo : to,
    limited: activity.capacityType === "LIMITED",
    maxPerBooking: rate?.maxPerBooking ?? undefined,
    rateId: rate?.id,
    adultId: adult?.id,
    tickets,
    days,
  };
}

const fitsSlot = (tour: BoardTour, s: Slot, people: number) => s.open && (s.s === null || s.s >= people) && people >= s.m;

/** The same answer check_availability gives, built from the board. Null when the board does not cover the day. */
export function availabilityFrom(tour: BoardTour, date: string, people: number): Availability | null {
  if (tour.failed || date < tour.from || date > tour.to) return null;
  const op = operatorFor(tour.doorId);
  if (!op || op.system !== "bokun") return null;
  const day = tour.days[date];
  const tooMany = tour.maxPerBooking !== undefined && people > tour.maxPerBooking;
  const times: AvailabilityTime[] = (day?.slots ?? []).map((s) => {
    const free = !tooMany && fitsSlot(tour, s, people);
    const note = s.w === "closed" ? "closed" : s.w === "few" && people < s.m ? `needs at least ${s.m} people` : free ? undefined : s.open && s.s !== null && s.s > 0 && s.s < people ? `only ${s.s} left` : s.open && people < s.m ? `needs at least ${s.m} people` : "sold out";
    return { time: s.t, free, seatsLeft: s.s ?? undefined, note };
  });
  const available = times.some((t) => t.free);
  const otherFreeDates = Object.entries(tour.days)
    .filter(([d, x]) => d !== date && !tooMany && x.slots.some((s) => fitsSlot(tour, s, people)))
    .map(([d]) => d)
    .sort();
  const adult = tour.adultId !== undefined ? day?.p[String(tour.adultId)] : undefined;
  const page = bokunPage(op, tour.productId);
  let note: string;
  if (available) note = `Free on ${date} for ${people}: ${times.filter((t) => t.free).map((t) => t.time).join(", ")}.`;
  else if (tooMany) note = `Not bookable online for ${people}: their page takes at most ${tour.maxPerBooking} per booking.`;
  else if (times.length > 0) note = `Not bookable for ${people} on ${date}. ${times.slice(0, 4).map((t) => `${t.time}: ${t.note ?? "not free"}`).join(", ")}.`;
  else note = `Not bookable online on ${date}: their calendar shows nothing on sale that day. It does not say if that means sold out, closed or not running.`;
  if (!available && otherFreeDates.length > 0) note += ` Days with room in the next ${BOARD_DAYS} days: ${otherFreeDates.join(", ")}.`;
  return {
    status: "done",
    businessId: tour.doorId,
    businessName: op.name,
    system: "Bokun",
    offer: { id: String(tour.productId), name: tour.title, duration: tour.duration },
    date,
    people,
    available,
    times,
    pricePerPerson: adult,
    total: adult !== undefined ? Math.round(adult * people * 100) / 100 : undefined,
    currency: adult !== undefined ? "EUR" : undefined,
    otherFreeDates: available ? undefined : otherFreeDates,
    bookingUrl: page,
    bookingUrlOpens: `${op.name}'s own booking page for this tour. Pick ${date} and ${people} ${people === 1 ? "person" : "people"} there, then pay ${op.name} directly. Findland takes no money.`,
    sourceUrl: page,
    readAt: tour.readAt,
    readBy: "booking system address",
    fromCache: true,
    note,
  };
}

const parseBoard = (raw: unknown): Board | null => {
  try {
    const b = (typeof raw === "string" ? JSON.parse(raw) : raw) as Board | null;
    return b && b.v === 1 && typeof b.tours === "object" ? b : null;
  } catch {
    return null;
  }
};

export async function readBoard(store: LimitStore = sharedLimitStore()): Promise<Board | null> {
  return parseBoard(await store.getCached(KEY).catch(() => null));
}

const freshMs = (now: number) => (finnish(now).time < "06:00" ? BOARD_FRESH_MS * 2 : BOARD_FRESH_MS);
const isDue = (t: BoardTour | undefined, today: string, now: number) => {
  if (!t) return true;
  const age = now - Date.parse(t.readAt);
  if (t.failed) return age > RETRY_FAILED_MS;
  return t.from !== today || age > freshMs(now);
};

/** How many tours are waiting for a read. A plan uses it to decide if a refresh should start. */
export function boardDue(board: Board | null, wanted: Wanted[], now: number): number {
  const today = finnish(now).date;
  return wanted.filter((w) => isDue(board?.tours[boardKey(w.doorId, w.productId)], today, now)).length;
}

const dayKey = (now: number) => `atlas:board:day:${new Date(now).toISOString().slice(0, 10)}`;

export type RefreshResult = { ran: boolean; why?: string; read: number; failed: number; stillDue: number; tours: number; readsToday: number; seconds: number };

/**
 * Reads the tours that are due, oldest first, until the time budget is used. One run at a time (a lock in the
 * store), so calling it more often reads nothing more. Stops for an hour when a booking system refuses us.
 */
export async function refreshBoard(wanted: Wanted[], o: { budgetMs: number }, deps: Partial<BoardDeps> = {}): Promise<RefreshResult> {
  const d = { ...defaults(), ...deps };
  const started = d.now();
  const today = finnish(started).date;
  const base: RefreshResult = { ran: false, read: 0, failed: 0, stillDue: 0, tours: 0, readsToday: 0, seconds: 0 };
  if (await d.store.getCached(STOP).catch(() => null)) return { ...base, why: "stopped for an hour after a booking system refused a read" };
  if (!(await d.store.claim(LOCK, Math.ceil(o.budgetMs / 1000) + 20).catch(() => false))) return { ...base, why: "another refresh is running" };
  const board: Board = (await readBoard(d.store)) ?? { v: 1, tours: {} };
  const keys = new Set(wanted.map((w) => boardKey(w.doorId, w.productId)));
  for (const k of Object.keys(board.tours)) if (!keys.has(k)) delete board.tours[k];
  let readsToday = Number(await d.store.getCached(dayKey(started)).catch(() => 0)) || 0;
  const save = () => d.store.setCached(KEY, JSON.stringify(board), 36 * 3600).catch((e: unknown) => console.log(`[atlas] board save error ${String(e)}`));

  const due = wanted
    .filter((w) => isDue(board.tours[boardKey(w.doorId, w.productId)], today, started))
    .sort((a, b) => Date.parse(board.tours[boardKey(a.doorId, a.productId)]?.readAt ?? "1970-01-01") - Date.parse(board.tours[boardKey(b.doorId, b.productId)]?.readAt ?? "1970-01-01"));
  let read = 0;
  let failed = 0;
  let why: string | undefined;
  const last = addDays(today, BOARD_DAYS - 1);
  const months = [...new Set([today.slice(0, 7), last.slice(0, 7)])];
  try {
    for (const w of due) {
      if (d.now() - started > o.budgetMs - 6_000) break;
      if (readsToday >= BOARD_DAILY_CAP) {
        why = `the board's own cap of ${BOARD_DAILY_CAP} reads a day is reached`;
        break;
      }
      if (!(await takeDailyCheck(d.store, undefined, d.now()))) {
        why = "the day's cap of reads of booking systems is reached";
        break;
      }
      readsToday++;
      await d.store.setCached(dayKey(started), String(readsToday), 2 * 86400).catch(() => {});
      const key = boardKey(w.doorId, w.productId);
      const old = board.tours[key];
      const op = operatorFor(w.doorId);
      if (!op || op.system !== "bokun") continue;
      const at = `https://${HOST}/widgets/${op.channel}/activity/${w.productId}`;
      const now = new Date(d.now()).toISOString();
      try {
        const keepFacts = old && !old.failed && d.now() - Date.parse(old.factsReadAt) < TOUR_FACTS_MS ? old : null;
        const tourJson = keepFacts
          ? {
              activity: {
                id: w.productId,
                title: keepFacts.title,
                durationText: keepFacts.duration ?? null,
                capacityType: keepFacts.limited ? "LIMITED" : "FREE_SALE",
                defaultRateId: keepFacts.rateId ?? -1,
                rates: [{ id: keepFacts.rateId ?? -1, maxPerBooking: keepFacts.maxPerBooking ?? null }],
                pricingCategories: keepFacts.tickets.map((t) => ({ id: t.id, fullTitle: t.title, ticketCategory: t.type, defaultCategory: t.id === keepFacts.adultId, ageQualified: t.byAge, minAge: t.minAge ?? null, maxAge: t.maxAge ?? null })),
              },
            }
          : await call(d, `tour ${w.productId}`, `${at}?availabilityRequired=1&currency=EUR&lang=en_GB`, z.unknown());
        const facts = Activity.parse(tourJson).activity;
        // One ticket of every type, so the answer carries the adult price and the child prices of each day.
        const body = { pricingCategories: facts.pricingCategories.map((c) => ({ id: c.id, quantity: 1 })) };
        const monthJsons: unknown[] = [];
        for (const ym of months) {
          monthJsons.push(await call(d, `month ${w.productId} ${ym}`, `${at}/${Number(ym.slice(0, 4))}/${Number(ym.slice(5, 7))}?currency=EUR&lang=en_GB`, z.unknown(), body));
        }
        const tour = boardTourFrom(w, tourJson, monthJsons, today, now, keepFacts?.factsReadAt ?? now);
        if (!tour) throw new Error("an answer in a form we could not read");
        board.tours[key] = tour;
        read++;
      } catch (e) {
        failed++;
        board.tours[key] = { doorId: w.doorId, productId: w.productId, title: w.title, readAt: now, factsReadAt: now, from: today, to: today, limited: false, tickets: [], days: {}, failed: e instanceof Error ? e.message : String(e) };
        if (e instanceof Refused) {
          why = `${e.message}: no more reads for an hour`;
          await d.store.setCached(STOP, "1", 3600).catch(() => {});
          break;
        }
        if (failed >= 4 && read === 0) {
          why = "four reads in a row failed";
          break;
        }
      }
      if ((read + failed) % 3 === 0) await save();
    }
    const stillDue = boardDue(board, wanted, d.now());
    if (stillDue === 0) board.passAt = new Date(d.now()).toISOString();
    await save();
    const out = { ran: true, why, read, failed, stillDue, tours: Object.values(board.tours).filter((t) => !t.failed).length, readsToday, seconds: Math.round((d.now() - started) / 100) / 10 };
    console.log(`[atlas] board refresh read ${read} failed ${failed} still due ${stillDue} reads today ${readsToday} ${out.seconds}s${why ? ` (${why})` : ""}`);
    return out;
  } finally {
    await d.store.release(LOCK).catch(() => {});
  }
}

/** The ticket the operator's booking page sells for a child of this age: one with an age range that holds the age. */
export const ticketForAge = (tour: BoardTour, age: number): TicketType | undefined =>
  tour.tickets.find((t) => t.byAge && t.id !== tour.adultId && t.minAge !== undefined && t.maxAge !== undefined && age >= t.minAge && age <= t.maxAge);

/**
 * The price for a group with children on one day, from the ticket types and prices in the operator's booking
 * system. A child whose age no ticket covers is counted at the adult price and named in noTicketForAges.
 * Null when the day has no adult price.
 */
export function partyPrice(tour: BoardTour, date: string, people: number, childAges: number[]) {
  const prices = tour.days[date]?.p;
  const adult = tour.tickets.find((t) => t.id === tour.adultId);
  const adultPrice = adult && prices ? prices[String(adult.id)] : undefined;
  if (!adult || adultPrice === undefined) return null;
  const count = new Map<number, number>();
  const noTicketForAges: number[] = [];
  for (const age of childAges.slice(0, people)) {
    const t = ticketForAge(tour, age);
    if (t && prices![String(t.id)] !== undefined) count.set(t.id, (count.get(t.id) ?? 0) + 1);
    else {
      // Older than every child ticket: an adult ticket is the normal one. Younger (or no child tickets at all for a
      // small child): the tour may not take them, so the child is never priced as an adult or a driver.
      const oldest = Math.max(-1, ...tour.tickets.filter((x) => x.byAge && x.id !== tour.adultId && x.maxAge !== undefined).map((x) => x.maxAge!));
      if (age <= oldest || (oldest < 0 && age < 12)) noTicketForAges.push(age);
      else count.set(adult.id, (count.get(adult.id) ?? 0) + 1);
    }
  }
  const adults = people - Math.min(childAges.length, people);
  if (adults > 0) count.set(adult.id, (count.get(adult.id) ?? 0) + adults);
  const tickets = tour.tickets.filter((t) => count.has(t.id)).map((t) => ({ ticket: t.title, count: count.get(t.id)!, eachEur: prices![String(t.id)] }));
  return {
    tickets,
    totalEur: Math.round(tickets.reduce((sum, t) => sum + t.count * t.eachEur, 0) * 100) / 100,
    noTicketForAges,
    ticketTypes: tour.tickets.map((t) => t.title),
  };
}
