import { after } from "next/server";
import type { Availability } from "@/contracts/availability";
import { checkAvailability, defaultDeps } from "@/availability/check";
import { allOperators, type Operator, type Product } from "@/availability/operators";
import { sharedStore } from "@/store/shared";

// Which aurora tours really have places tonight and tomorrow, read with book1's check_availability from the
// operator's own booking calendar (Bokun operators today). Read only: nothing is held, typed or paid.
// One tour per operator, kept for an hour, so this never uses more than a quarter of the day's 400 live checks.

const KEEP_SECONDS = 60 * 60;
const LOCK_SECONDS = 90;
const AURORA = /aurora|northern light/i;
const NOT_THE_PLAIN_TOUR = /private|workshop|autumn|summer|quad|full day|new year|ski/i;

export type PlacesNight = { date: string; label: string };
type Store = { getCached(key: string): Promise<string | null>; setCached(key: string, value: string, seconds: number): Promise<void> };

export type PlacesDeps = {
  operators(): Operator[];
  check(input: { businessId: string; date: string; people: number; offer: string }): Promise<Availability>;
  store: Store;
  now(): number;
  /** How long the answer waits for a first read. After that the read goes on and the answer says "reading". */
  budgetMs: number;
  later(work: Promise<unknown>): void;
};

/** The operator's cheapest ordinary aurora tour: not private, not a workshop, not a summer product. */
export function plainAuroraTour(op: Operator): Product | null {
  const fits = op.products.filter((p) => AURORA.test(p.title) && !NOT_THE_PLAIN_TOUR.test(p.title));
  return fits.sort((a, b) => (a.fromPrice ?? 1e9) - (b.fromPrice ?? 1e9))[0] ?? null;
}

const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
const localDate = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(new Date(ms));

function nightView(a: Availability, night: PlacesNight, nowMs: number) {
  const read = a.status === "done";
  // A departure earlier today has already left.
  const today = localDate(nowMs) === night.date;
  const times = a.times.filter((t) => !(today && /^\d\d:\d\d$/.test(t.time) && t.time <= hhmm(nowMs)));
  const free = times.filter((t) => t.free);
  const left = read && a.available && free.length === 0 && a.times.some((t) => t.free);
  const available = !read ? null : left ? false : a.available;
  const price = a.pricePerPerson !== undefined ? `, ${a.currency === "EUR" || !a.currency ? "€" : `${a.currency} `}${a.pricePerPerson} each` : "";
  const line = !read
    ? `${night.label}: not read. ${a.note}`
    : left
      ? `${night.label}: today's departures have already left.`
      : available
        ? `${night.label}: places at ${free.map((t) => t.time + (t.seatsLeft !== undefined ? ` (${t.seatsLeft} left)` : "")).join(", ")}${price}.`
        : `${night.label}: ${a.note}`;
  return {
    night: night.date,
    label: night.label,
    available,
    times: times.slice(0, 6).map((t) => ({ time: t.time, free: t.free, seatsLeft: t.seatsLeft })),
    pricePerPerson: a.pricePerPerson,
    total: a.total,
    currency: a.currency,
    line,
    readAt: a.readAt,
  };
}

// At most this many calendars per booking system per outlook (each system reads through one queue), each night
// given up after CHECK_MS, so the reads never queue a check_availability on the same server behind them for long.
export const MAX_PER_SYSTEM = 2;
const CHECK_MS = 6000;
const giveUp = <T,>(work: Promise<T>, fallback: () => T) =>
  Promise.race([work, new Promise<T>((resolve) => setTimeout(() => resolve(fallback()), CHECK_MS).unref?.())]);

async function readAll(nights: PlacesNight[], people: number, deps: PlacesDeps) {
  const perSystem = new Map<string, number>();
  const picked = deps
    .operators()
    .flatMap((op) => {
      const tour = plainAuroraTour(op);
      return tour ? [{ op, tour }] : [];
    })
    .filter(({ op }) => {
      const n = perSystem.get(op.system) ?? 0;
      perSystem.set(op.system, n + 1);
      return n < MAX_PER_SYSTEM;
    });
  let late = 0; // nights whose calendar did not answer in time: such a read is not kept
  const checked = await Promise.all(
    picked.map(async ({ op, tour }) => {
      const answers = await Promise.all(
        nights.map((n) =>
          giveUp(
            deps
              .check({ businessId: op.doorId, date: n.date, people, offer: tour.title })
              .catch((e): Availability => ({ status: "could_not_read", businessId: op.doorId, date: n.date, people, available: null, times: [], note: `The check failed (${String(e).slice(0, 80)}).` })),
            (): Availability => {
              late++;
              return { status: "could_not_read", businessId: op.doorId, date: n.date, people, available: null, times: [], note: "Their calendar did not answer in time." };
            },
          ),
        ),
      );
      const first = answers.find((a) => a.bookingUrl) ?? answers[0];
      return {
        doorId: op.doorId,
        business: op.name,
        tour: tour.title,
        system: op.system === "fareharbor" ? "FareHarbor" : "Bokun",
        nights: answers.map((a, i) => nightView(a, nights[i], deps.now())),
        bookingUrl: first?.bookingUrl,
        sourceUrl: first?.sourceUrl ?? op.channelSeenOn,
      };
    }),
  );
  return { readAt: new Date(deps.now()).toISOString(), people, checked, late };
}

type Read = Awaited<ReturnType<typeof readAll>>;
const running = new Map<string, Promise<Read>>();

const NOTE =
  "Read from each operator's own booking calendar, one ordinary aurora tour per operator. Seats are not held and can sell: say when it was read, " +
  "and call check_availability with the doorId for a fresh read or another tour before the traveller books. They book and pay on the operator's own page.";

export async function tourPlaces(nights: PlacesNight[], people: number, deps: PlacesDeps) {
  if (nights.length === 0 || deps.operators().every((op) => !plainAuroraTour(op))) {
    return { status: "none" as const, line: "We cannot read any aurora tour's calendar for these nights. Use the list below and the operators' own pages." };
  }
  const key = `aurora:places:${nights.map((n) => n.date).join(",")}:${people}`;
  const done = (r: Read) => ({
    status: "done" as const,
    people: r.people,
    readAt: r.readAt,
    withPlaces: r.checked.filter((c) => c.nights.some((n) => n.available)).map((c) => c.business),
    checked: r.checked,
    line: r.checked.map((c) => `${c.business}, ${c.tour}, for ${r.people}: ${c.nights.map((n) => n.line).join(" ")}`).join(" | "),
    note: NOTE,
  });
  const reading = {
    status: "reading" as const,
    line: "The operators' calendars are being read right now. Call aurora_outlook again in 30 seconds for the tours with places. Until then use the list below.",
  };
  try {
    const hit = await deps.store.getCached(key);
    if (hit) return done(JSON.parse(hit) as Read);
    if (!running.has(key) && (await deps.store.getCached(`${key}:lock`))) return reading;
  } catch (e) {
    console.log(`aurora places cache read error ${(e as Error).message}`);
  }
  let run = running.get(key);
  if (!run) {
    await deps.store.setCached(`${key}:lock`, "1", LOCK_SECONDS).catch(() => {});
    run = readAll(nights, people, deps)
      .then(async (r) => {
        // Kept only when no calendar timed out and at least one was read, so a slow minute is tried again soon.
        if (r.late === 0 && r.checked.some((c) => c.nights.some((n) => n.available !== null))) await deps.store.setCached(key, JSON.stringify(r), KEEP_SECONDS).catch(() => {});
        return r;
      })
      .finally(() => running.delete(key));
    running.set(key, run);
  }
  const late = new Promise<null>((r) => setTimeout(() => r(null), deps.budgetMs));
  const got = await Promise.race([run.catch(() => null), late]);
  if (got) return done(got);
  deps.later(run.catch(() => null));
  return reading;
}

export function defaultPlacesDeps(budgetMs: number): PlacesDeps {
  // No browser from here: when the fast read fails the night is marked "not read".
  const checkDeps = { ...defaultDeps(), startBrowser: undefined };
  return {
    operators: allOperators,
    check: (input) => checkAvailability(input, checkDeps),
    store: sharedStore,
    now: () => Date.now(),
    budgetMs,
    later: (work) => {
      try {
        after(() => work);
      } catch {
        // Outside a request (a script or a test) the read simply goes on.
      }
    },
  };
}
