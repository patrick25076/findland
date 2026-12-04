import type { Door } from "@/contracts/door";
import { SteadySchema, type Steady } from "@/contracts/steady";
import stored from "../../../data/time-machine/rovaniemi-steady.json";

export const MIN_MONTHS_APART = 3;
const MIN_OFFERS = 2;
const MIN_OFFER_CHARS = 8;

/** National digits without the leading 0 or +358, so "+358 40 716 1852" and "040 7161852" compare equal. */
export function phoneDigits(phone: string | undefined): string {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^00358|^358/, "").replace(/^0+/, "");
  return d.length >= 6 ? d : "";
}

/**
 * What a kept copy says that we matched: the phone number and the service names, as short quotes (at most 12).
 * Only these go public: the full copies are the business's own text and stay on the team's machine
 * (data/time-machine/private/, not in git).
 */
export function matchedIn(text: string, phone: string | undefined, offers: string[]): string[] {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = offers.map((o) => o.trim().split(/\s+/).map(escape).join("\\s+"));
  const digits = phoneDigits(phone);
  if (digits) parts.push(digits.split("").join("\\D{0,3}"));
  if (!parts.length) return [];
  const re = new RegExp(`(${parts.join("|")})`, "gi");
  return [...new Set((text.match(re) ?? []).map((m) => m.replace(/\s+/g, " ").trim()))].slice(0, 12);
}

export type Matches = Record<string, { url: string; oldest: { acquiredAt: string; found: string[] }; newest: { acquiredAt: string; found: string[] } }>;

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ");

const monthName = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

export function monthsApart(a: string, b: string): number {
  const [x, y] = [new Date(a), new Date(b)];
  return (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth();
}

export type Copy = { acquiredAt: string; text: string };

/**
 * What the oldest and newest kept copy of the home page both say about this door.
 * Null when the copies are under 3 months apart, or when neither the phone nor two offers are on both.
 */
export function steadyFrom(door: Door, oldest: Copy, newest: Copy, copiesKept: number): Steady | null {
  if (!door.website) return null;
  const apart = monthsApart(oldest.acquiredAt, newest.acquiredAt);
  if (apart < MIN_MONTHS_APART) return null;

  const digits = phoneDigits(door.phone);
  const hasPhone = (c: Copy) => digits !== "" && c.text.replace(/\D/g, "").includes(digits);
  const phone = hasPhone(oldest) && hasPhone(newest) ? door.phone : undefined;

  const [o, n] = [flat(oldest.text), flat(newest.text)];
  const named = door.offers
    .map((x) => x.name.trim())
    .filter((name) => name.length >= MIN_OFFER_CHARS && o.includes(flat(name)) && n.includes(flat(name)));
  const offers = named.length >= MIN_OFFERS ? [...new Set(named)] : [];
  if (!phone && offers.length === 0) return null;

  const said = [phone ? "the same phone number" : "", offers.length ? `${offers.length} of its services` : ""]
    .filter(Boolean)
    .join(" and ");
  const [then, now] = [monthName(oldest.acquiredAt), monthName(newest.acquiredAt)];
  return {
    line: `Steady: ${said} on its home page in ${then} and in ${now}, ${apart} months apart.`,
    url: door.website,
    oldestCopy: oldest.acquiredAt,
    newestCopy: newest.acquiredAt,
    monthsApart: apart,
    copiesKept,
    phone,
    offers,
    sources: [
      { label: `copy kept ${then}`, href: `/copy/${door.id}/oldest` },
      { label: `copy kept ${now}`, href: `/copy/${door.id}/newest` },
    ],
  };
}

const byDoor = new Map<string, Steady>(
  Object.entries(stored as Record<string, unknown>).flatMap(([id, v]) => {
    const p = SteadySchema.safeParse(v);
    return p.success ? [[id, p.data] as const] : [];
  }),
);

/**
 * The stored result for a door, checked against the door as it is now: when the door's phone or one of
 * the named offers has changed since the copies were compared, the answer is undefined.
 */
export function steadyFor(door: Pick<Door, "id" | "phone" | "offers">): Steady | undefined {
  const s = byDoor.get(door.id);
  if (!s) return undefined;
  if (s.phone && phoneDigits(s.phone) !== phoneDigits(door.phone)) return undefined;
  const names = new Set(door.offers.map((x) => x.name.trim()));
  return s.offers.every((x) => names.has(x)) ? s : undefined;
}
