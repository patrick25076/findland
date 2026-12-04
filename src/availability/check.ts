import { createHash } from "node:crypto";
import { z } from "zod";
import { AvailabilitySchema, type Availability } from "@/contracts/availability";
import type { Door } from "@/contracts/door";
import { findAlternatives } from "@/availability/alternatives";
import { bokunPage, readBokun, type BokunDeps, type BokunRead } from "@/availability/bokun";
import { fareharborPage, readFareharbor } from "@/availability/fareharbor";
import { johkuPage, readJohku } from "@/availability/johku";
import { sharedLimitStore, takeDailyCheck, waitForSite, type LimitStore } from "@/availability/limits";
import { liveOperatorFor as operatorFor, offerList, pickProduct, type AnyOperator as Operator, type Product } from "@/availability/operators";
import { appUrl } from "@/owner-channel/form/boat-channel";
import { sharedStore } from "@/store/shared";

// check_availability: is this operator free on this date for this many people, at what times, at what price,
// and the link to its own booking page. Read from the operator's own booking system, read only.
// We never hold seats, never type a person's details and never pay. The traveller books on the operator's page.

export const CheckInput = z.object({
  businessId: z.string().min(1).describe("Business id (doorId) from find_businesses"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("The day, YYYY-MM-DD, local time in Finland"),
  people: z.number().int().min(1).max(30).describe("Number of people"),
  offer: z.string().max(200).optional().describe('The tour, in the business\'s own words from its offers, e.g. "husky safari"'),
  useBrowser: z
    .boolean()
    .optional()
    .describe("Leave out. true only when the user asks to see the page: a cloud browser opens the business's booking page, picks the date and people, and keeps a screenshot. Takes about 20 seconds, answers status checking"),
});
export const CheckIdInput = z.object({ checkId: z.string().min(1).describe("checkId from check_availability") });

export const CACHE_SECONDS = 15 * 60;
// An answer should be back within 8 seconds: reads of other tours start only while there is time left.
const ANSWER_MS = 7_800;
// A browser visit is cut off after 2 minutes. A "checking" answer older than that is dropped, so it cannot hang.
export const PENDING_SECONDS = 150;
const SYSTEM_NAME = { bokun: "Bokun", fareharbor: "FareHarbor", johku: "Johku" } as const;

/** The operator's own booking page for one tour, nothing filled in. */
const tourPage = (op: Operator, product: Product) =>
  op.system === "bokun" ? bokunPage(op, product.id) : op.system === "fareharbor" ? fareharborPage(op, product.id) : johkuPage(op, product);

export type CheckDeps = {
  getDoor(id: string): Promise<Door | null>;
  store: LimitStore;
  bokun: BokunDeps;
  now(): Date;
  /** Starts the browser visit for a stored check and returns at once. False when no browser can be used. */
  startBrowser?(checkId: string): Promise<boolean>;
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
  store.setCached(checkKey(a.checkId!), JSON.stringify(a), a.status === "checking" ? PENDING_SECONDS : CACHE_SECONDS).catch((e: unknown) => console.log(`[availability] cache set error ${String(e)}`));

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
  const reader: BokunDeps = { ...deps.bokun, timeLeft: () => ANSWER_MS - (deps.now().getTime() - started) };
  const hit = await cached(deps.store, checkId);
  if (hit && hit.status === "checking") return hit;
  if (hit && hit.status === "done" && !(input.useBrowser && !hit.screenshotUrl)) return { ...hit, fromCache: true, seconds: (deps.now().getTime() - started) / 1000 };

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

  // The browser path: asked for, or the fallback when the fast read fails. Answers "checking" at once.
  const viaBrowser = async (): Promise<Availability | null> => {
    // The browser knows Bokun's calendar page and FareHarbor's page for one time.
    if (!deps.startBrowser || op.system === "johku") return null;
    const pending: Availability = {
      ...common,
      status: "checking",
      bookingUrl: tourPage(op, product),
      note: `A browser is opening ${name}'s booking page to read ${date} for ${people}. It only reads. Usually done in 20 to 45 seconds.`,
      nextStep: "Call get_availability with checkId in 10 seconds, and again until status is not checking.",
    };
    await keep(deps.store, pending);
    if (await deps.startBrowser(checkId).catch(() => false)) return pending;
    return null;
  };
  if (input.useBrowser) {
    const pending = await viaBrowser();
    if (pending) return pending;
  }

  try {
    const read =
      op.system === "bokun"
        ? await readBokun(op, product, date, people, reader)
        : op.system === "fareharbor"
          ? await readFareharbor(op, product, date, people, reader)
          : await readJohku(op, product, date, people, reader);
    const done = (base: typeof common, r: BokunRead): Availability => ({
      ...base,
      status: "done",
      offer: r.offer,
      available: r.available,
      times: r.times,
      pricePerPerson: r.pricePerPerson,
      total: r.total,
      currency: r.currency,
      priceNote: r.priceNote,
      otherFreeDates: r.otherFreeDates.length ? r.otherFreeDates : undefined,
      bookingUrl: r.bookingUrl,
      bookingUrlOpens:
        r.bookingUrlOpens ?? `${name}'s own booking page for this tour. Pick ${date} and ${people} ${people === 1 ? "person" : "people"} there, then pay ${name} directly. Findland takes no money.`,
      sourceUrl: r.sourceUrl,
      readAt: deps.now().toISOString(),
      readBy: "booking system address",
      fromCache: false,
      seconds: (deps.now().getTime() - started) / 1000,
      note: r.note,
      nextStep: r.available
        ? "Give the traveller the times, the price and bookingUrl. Seats are not held: say when it was read."
        : r.available === null
          ? "Say the times are open online but room for the group is not confirmed, and give bookingUrl to see the seats."
          : "Offer another date from otherFreeDates, or another business.",
    });
    let out = done(common, read);
    if (read.available === false) {
      // No room: in the same answer, the next two days and this operator's other tours of the same kind.
      const alt = await findAlternatives(op, product, date, people, read, {
        reader,
        timeLeft: () => ANSWER_MS - (deps.now().getTime() - started),
        takeCheck: () => takeDailyCheck(deps.store, undefined, deps.now().getTime()),
        onRead: async (p, r) => {
          const id = checkIdFor(businessId, String(p.id), date, people);
          await keep(deps.store, done({ ...common, checkId: id, offer: { id: String(p.id), name: p.title, duration: p.duration ?? undefined } }, r));
        },
      }).catch(() => null);
      if (alt && (alt.alternatives.length || alt.note)) {
        out = {
          ...out,
          alternatives: alt.alternatives.length ? alt.alternatives : undefined,
          notChecked: alt.notChecked.length ? alt.notChecked : undefined,
          note: `${out.note} ${alt.note}`.trim(),
          seconds: (deps.now().getTime() - started) / 1000,
          nextStep: alt.alternatives.length
            ? "Tell the traveller the asked tour has no room, then offer what is in alternatives, each with its own bookingUrl. Seats are not held: say when it was read."
            : alt.notChecked.length
              ? "Tell the traveller there is no room. To read one of the tours in notChecked, call check_availability again with it as offer. Or offer another business."
              : out.nextStep,
        };
      }
    }
    await keep(deps.store, out);
    return out;
  } catch (e) {
    const why = e instanceof Error && e.name === "TimeoutError" ? "their booking system did not answer in time" : e instanceof Error ? e.message : String(e);
    // A browser is the fallback only when their system was slow or answered in a new form. When it refuses us
    // (an error status such as 403 or 429) we stop: a browser would be a way round their no.
    const refused = e instanceof Error && /answered \d{3}/.test(e.message);
    // FareHarbor's page asks the same addresses we do, so a browser is no help when they do not answer.
    const pending = input.useBrowser || refused || op.system !== "bokun" ? null : await viaBrowser();
    if (pending) return pending;
    const out: Availability = {
      ...common,
      status: "could_not_read",
      bookingUrl: tourPage(op, product),
      bookingUrlOpens: `${name}'s own booking page for this tour. Nothing is filled in.`,
      sourceUrl: op.channelSeenOn,
      readAt: deps.now().toISOString(),
      seconds: (deps.now().getTime() - started) / 1000,
      note: `We could not read ${name}'s calendar (${why}), so we do not know if ${date} is free. Check on their own page.`,
    };
    // Overwrites a "checking" that could not start, so get_availability does not wait for ever.
    await keep(deps.store, out);
    return out;
  }
}

/** For the browser route: the stored answer of a check, and a way to store the finished one. */
export const storedCheck = (store: LimitStore, checkId: string) => cached(store, checkId);
export const storeCheck = (store: LimitStore, a: Availability) => keep(store, a);

// Off switch: AVAILABILITY_BROWSER=off. On by default wherever BOAT_API_KEY is set.
export const browserAllowed = () => Boolean(process.env.BOAT_API_KEY) && process.env.AVAILABILITY_BROWSER !== "off";

async function startBrowserVisit(checkId: string): Promise<boolean> {
  if (!browserAllowed()) return false;
  const t = Date.now();
  let outcome = "error";
  try {
    const res = await fetch(`${appUrl()}/api/availability/browse`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkId }),
      signal: AbortSignal.timeout(6_000),
    });
    outcome = res.ok ? "ok" : `error ${res.status}`;
    return res.ok;
  } catch {
    return false;
  } finally {
    console.log(`[availability] start browser ${checkId} ${Date.now() - t}ms ${outcome}`);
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
    store: sharedLimitStore(),
    bokun: { fetch, gate: (site) => waitForSite(sharedLimitStore(), site), cache: sharedLimitStore() },
    now: () => new Date(),
    startBrowser: startBrowserVisit,
  };
}
