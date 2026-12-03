import type { Booking, BookingStatus } from "@/contracts/booking";
import type { Door, Weekday } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import type { Store } from "@/contracts/store";
import type { WalletService } from "@/contracts/wallet-service";

// find_businesses logic: search, build or reuse doors, then rank.
// Order: fits the request, then bookable (claimed with credits), then how reliably the owner answers.
// Ties are shuffled. A door over its party limit or full for the slot is left out. Nothing here can be bought.

export type FindRequest = { query: string; town?: string; when?: string; partySize?: number };

export type FindDeps = { doorBuilder: DoorBuilder; store: Store; wallet: WalletService };

export type FindOptions = { max?: number; random?: () => number };

export type Ranked = {
  door: Door;
  fits: boolean;
  bookable: boolean;
  reliability: number;
  whyNot?: string;
};

const TAKEN: BookingStatus[] = ["confirmed", "in_window", "charged"];
const ANSWERED: BookingStatus[] = ["confirmed", "declined", "counter_offer", "in_window", "charged", "cancelled"];
const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function words(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
}

function relevance(door: Door, q: string[]) {
  const hay = words([door.name, door.town, ...door.offers.map((o) => o.name), ...door.facts.map((f) => f.value)].join(" "));
  return q.filter((w) => hay.some((h) => h.startsWith(w) || w.startsWith(h))).length;
}

function helsinkiTime(when: string): { day: Weekday; hour: number } | null {
  const local = when.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (local && !/(Z|[+-]\d{2}:?\d{2})$/.test(when)) {
    const [, y, mo, d, h] = local.map(Number);
    return { day: WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()], hour: h };
  }
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: get("weekday").toLowerCase().slice(0, 3) as Weekday, hour: Number(get("hour")) };
}

function sameSlot(a: string, b: string) {
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  return Number.isNaN(ta) || Number.isNaN(tb) ? a.slice(0, 16) === b.slice(0, 16) : ta === tb;
}

// Share of requests the owner answered. No history counts as 0.5, so new doors are not buried.
export function reliability(bookings: Booking[]) {
  const asked = bookings.filter((b) => b.status !== "requested" && b.status !== "refused");
  if (asked.length === 0) return 0.5;
  return asked.filter((b) => ANSWERED.includes(b.status)).length / asked.length;
}

function outOfLimits(door: Door, req: FindRequest): string | null {
  const lim = door.limits;
  if (!lim || !req.when) return null;
  const t = helsinkiTime(req.when);
  if (!t) return null;
  if (!lim.days.includes(t.day)) return `The owner takes bookings only on ${lim.days.join(", ")}.`;
  if (t.hour < lim.fromHour || t.hour >= lim.toHour) {
    return `The owner takes bookings only between ${lim.fromHour}:00 and ${lim.toHour}:00.`;
  }
  return null;
}

function slotFull(door: Door, bookings: Booking[], req: FindRequest) {
  if (!req.when) return false;
  const taken = bookings.filter((b) => TAKEN.includes(b.status) && sameSlot(b.request.when, req.when!));
  if (taken.length === 0) return false;
  const max = door.limits?.maxPartySize;
  if (!max) return true;
  const people = taken.reduce((n, b) => n + b.request.partySize, 0);
  return people + (req.partySize ?? 1) > max;
}

async function notBookable(door: Door, wallet: WalletService): Promise<string | null> {
  if (door.status === "unclaimed") return "The owner has not claimed this door yet. Facts only: contact them directly.";
  if (door.status === "paused" || door.status === "off") return "The owner has switched this door off.";
  const w = await wallet.balance(door.id);
  if (w.credits - w.held <= 0) return "This business cannot take requests through us right now. Contact them directly.";
  return null;
}

export async function findAndRank(req: FindRequest, deps: FindDeps, opts: FindOptions = {}): Promise<Ranked[]> {
  const max = opts.max ?? 5;
  const random = opts.random ?? Math.random;
  const search = [req.query, req.town].filter(Boolean).join(" ");

  const started = performance.now();
  const built = await deps.doorBuilder.find(search, max).catch((e: unknown) => {
    console.log(`doors find "${search}" ${Math.round(performance.now() - started)}ms error ${String(e)}`);
    return [] as Door[];
  });
  for (const d of built) if (!(await deps.store.getDoor(d.id))) await deps.store.saveDoor(d);

  const q = words(search);
  const town = req.town?.toLowerCase();
  const builtIds = new Set(built.map((d) => d.id));
  const candidates = (await deps.store.listDoors()).filter(
    (d) => (!town || d.town.toLowerCase() === town) && (builtIds.has(d.id) || relevance(d, q) > 0),
  );

  const scored: (Ranked & { tie: number })[] = [];
  for (const door of candidates) {
    if (req.partySize && door.limits && req.partySize > door.limits.maxPartySize) continue;
    const bookings = await deps.store.listBookings(door.id);
    if (slotFull(door, bookings, req)) continue;
    const limitsWhy = outOfLimits(door, req);
    const walletWhy = await notBookable(door, deps.wallet);
    const whyNot = walletWhy ?? limitsWhy ?? undefined;
    scored.push({
      door,
      fits: limitsWhy === null,
      bookable: walletWhy === null,
      reliability: reliability(bookings),
      whyNot,
      tie: random(),
    });
  }

  scored.sort(
    (a, b) =>
      Number(b.fits) - Number(a.fits) ||
      Number(b.bookable) - Number(a.bookable) ||
      b.reliability - a.reliability ||
      a.tie - b.tie,
  );
  return scored.slice(0, max).map(({ tie: _tie, ...r }) => r);
}
