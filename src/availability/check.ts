import { createHash } from "node:crypto";
import { z } from "zod";
import { AvailabilitySchema, type Availability } from "@/contracts/availability";
import type { Door } from "@/contracts/door";
import { readBokun, type BokunDeps } from "@/availability/bokun";
import { takeDailyCheck, waitForSite, type LimitStore } from "@/availability/limits";
import { offerList, operatorFor, pickProduct } from "@/availability/operators";
import { sharedStore } from "@/store/shared";

// check_availability: is this operator free on this date for this many people, at what times, at what price,
// and the link to its own booking page. Read from the operator's own booking system, read only.
// We never hold seats, never type a person's details and never pay. The traveller books on the operator's page.

export const CheckInput = z.object({
  businessId: z.string().min(1).describe("Business id (doorId) from find_businesses"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("The day, YYYY-MM-DD, local time in Finland"),
  people: z.number().int().min(1).max(30).describe("Number of people"),
  offer: z.string().max(200).optional().describe('The tour, in the business\'s own words from its offers, e.g. "husky safari"'),
});
export const CheckIdInput = z.object({ checkId: z.string().min(1).describe("checkId from check_availability") });

export const CACHE_SECONDS = 15 * 60;
const SYSTEM_NAME = { bokun: "Bokun" } as const;

export type CheckDeps = {
  getDoor(id: string): Promise<Door | null>;
  store: LimitStore;
  bokun: BokunDeps;
  now(): Date;
};

const checkKey = (id: string) => `avail:check:${id}`;
export const checkIdFor = (businessId: string, offerId: string, date: string, people: number) =>
  `chk_${createHash("sha1").update(`${businessId}|${offerId}|${date}|${people}`).digest("hex").slice(0, 14)}`;

async function cached(store: LimitStore, checkId: string): Promise<Availability | null> {
  const raw: unknown = await store.getCached(checkKey(checkId)).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = AvailabilitySchema.safeParse(typeof raw === "string" ? JSON.parse(raw) : raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const keep = (store: LimitStore, a: Availability) =>
  store.setCached(checkKey(a.checkId!), JSON.stringify(a), CACHE_SECONDS).catch((e: unknown) => console.log(`[availability] cache set error ${String(e)}`));

const plainLink = (door: Door | null) => door?.website;

export async function checkAvailability(input: z.infer<typeof CheckInput>, deps: CheckDeps = defaultDeps()): Promise<Availability> {
  const started = deps.now().getTime();
  const { businessId, date, people } = input;
  const base = { businessId, date, people, available: null, times: [] };
  const door = await deps.getDoor(businessId).catch(() => null);
  const op = operatorFor(businessId);
  if (!door && !op) {
    return { ...base, status: "no_live_check", note: `No business with id ${businessId}. Use find_businesses first.` };
  }
  const name = door?.name ?? op?.name;
  const today = deps.now().toISOString().slice(0, 10);
  if (date < today) return { ...base, businessName: name, status: "could_not_read", note: `${date} is in the past.`, bookingUrl: plainLink(door) };

  if (!op) {
    return {
      ...base,
      businessName: name,
      status: "no_live_check",
      bookingUrl: plainLink(door),
      bookingUrlOpens: plainLink(door) ? "Their website. Nothing is filled in." : undefined,
      sourceUrl: plainLink(door),
      note: `We cannot read ${name}'s calendar yet, so we do not know if ${date} is free. Check on their own site.`,
    };
  }

  const product = pickProduct(op, input.offer, date);
  if (!product) {
    return {
      ...base,
      businessName: name,
      system: SYSTEM_NAME[op.system],
      status: "choose_offer",
      offers: offerList(op, date),
      sourceUrl: op.channelSeenOn,
      note: input.offer
        ? `${name} sells nothing called "${input.offer}" on its booking page. Pick one of offers and call again with it as offer.`
        : `${name} sells ${op.products.length} things on its booking page. Pick one of offers and call again with it as offer.`,
      nextStep: "Call check_availability again with offer set to one of the names in offers.",
    };
  }

  const checkId = checkIdFor(businessId, String(product.id), date, people);
  const hit = await cached(deps.store, checkId);
  if (hit && hit.status === "done") return { ...hit, fromCache: true, seconds: (deps.now().getTime() - started) / 1000 };

  const common = {
    ...base,
    checkId,
    businessName: name,
    system: SYSTEM_NAME[op.system],
    offer: { id: String(product.id), name: product.title, duration: product.duration ?? undefined },
  };
  if (!(await takeDailyCheck(deps.store, undefined, deps.now().getTime()))) {
    return {
      ...common,
      status: "limit",
      bookingUrl: plainLink(door),
      note: "We reached today's limit of live checks. Check on their own site.",
    };
  }

  try {
    const read = await readBokun(op, product, date, people, deps.bokun);
    const out: Availability = {
      ...common,
      status: "done",
      offer: read.offer,
      available: read.available,
      times: read.times,
      pricePerPerson: read.pricePerPerson,
      total: read.total,
      currency: read.currency,
      priceNote: read.priceNote,
      otherFreeDates: read.otherFreeDates.length ? read.otherFreeDates : undefined,
      bookingUrl: read.bookingUrl,
      bookingUrlOpens: `${name}'s own booking page for this tour. Pick ${date} and ${people} ${people === 1 ? "person" : "people"} there, then pay ${name} directly. Findland takes no money.`,
      sourceUrl: read.sourceUrl,
      readAt: deps.now().toISOString(),
      readBy: "booking system address",
      fromCache: false,
      seconds: (deps.now().getTime() - started) / 1000,
      note: read.note,
      nextStep: read.available
        ? "Give the traveller the times, the price and bookingUrl. Seats are not held: say when it was read."
        : "Offer another date from otherFreeDates, or another business.",
    };
    await keep(deps.store, out);
    return out;
  } catch (e) {
    const why = e instanceof Error && e.name === "TimeoutError" ? "their booking system did not answer in time" : e instanceof Error ? e.message : String(e);
    return {
      ...common,
      status: "could_not_read",
      bookingUrl: `https://widgets.bokun.io/online-sales/${op.channel}/experience/${product.id}`,
      bookingUrlOpens: `${name}'s own booking page for this tour. Nothing is filled in.`,
      sourceUrl: op.channelSeenOn,
      readAt: deps.now().toISOString(),
      seconds: (deps.now().getTime() - started) / 1000,
      note: `We could not read ${name}'s calendar (${why}), so we do not know if ${date} is free. Check on their own page.`,
    };
  }
}

export async function getAvailability(input: z.infer<typeof CheckIdInput>, deps: Pick<CheckDeps, "store"> = defaultDeps()): Promise<Availability | { error: string }> {
  const hit = await cached(deps.store, input.checkId);
  if (!hit) return { error: `No check with id ${input.checkId}, or it is older than 15 minutes. Call check_availability again.` };
  return { ...hit, fromCache: hit.status === "done" };
}

export function defaultDeps(): CheckDeps {
  return {
    getDoor: (id) => sharedStore.getDoor(id),
    store: sharedStore,
    bokun: { fetch, gate: (site) => waitForSite(sharedStore, site) },
    now: () => new Date(),
  };
}
