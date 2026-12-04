import { readPageOnBoat, type ReadJob, type ReadVisit } from "../../browser/boat/read-visit";
import type { Availability } from "@/contracts/availability";
import { summarizeBokunRaw, type BokunDeps } from "@/availability/bokun";
import { readFareharbor, ticketPrice } from "@/availability/fareharbor";
import { freeBrowserSlot, takeBrowserSlot, waitForSite, type LimitStore } from "@/availability/limits";
import { operatorFor, type BokunOperator as Operator, type FareharborOperator, type Product } from "@/availability/operators";

// The browser path: a cloud browser opens the operator's own booking page, picks the date and the number of
// people, and stops. What it brings back is what the page itself loaded, plus a screenshot.
// It never types, never adds to a cart and never opens a checkout (browser/boat/read-guard.ts).

export const SHOT_SECONDS = 6 * 3600;
const shotKey = (checkId: string) => `avail:shot:${checkId}`;
const LATEST_KEY = "avail:latest";

/** The clicks for a Bokun calendar page: more people, the month, the day. Nothing after that. */
export function bokunJob(op: Operator, product: Product, date: string, people: number, today: string): ReadJob {
  const monthsAhead = (Number(date.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(today.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return {
    url: `https://widgets.bokun.io/online-sales/${op.channel}/experience-calendar/${product.id}`,
    readPosts: [`^https://widgets\\.bokun\\.io/widgets/${op.channel}/activity/${product.id}/(-1|\\d{4})/(-1|\\d{1,2})\\?`],
    capture: [
      { name: "tour", pattern: `/widgets/${op.channel}/activity/${product.id}\\?` },
      { name: "month", pattern: `/widgets/${op.channel}/activity/${product.id}/\\d{4}/\\d{1,2}\\?` },
    ],
    steps: [
      { do: "click", selector: '[data-testid="plus-button"]', untilQuantity: people, why: "one more person" },
      { do: "click", selector: '[aria-label="Go forward 1 month"]', times: Math.max(0, monthsAhead), why: "next month" },
      {
        do: "click",
        selector: `button[data-testid="Available"]:has([data-testid="day-of-month-${day}"])`,
        // Days of the month before show at the top of the grid, days of the month after at the bottom.
        pick: day <= 14 ? "first" : "last",
        why: `day ${day}`,
      },
    ],
  };
}

/** True when the calendar the page loaded has the asked day in it. */
export function showsDay(monthJson: unknown, date: string): boolean {
  const weeks = (monthJson as { calendar?: { weeks?: { days?: { dateObj?: number }[] }[] } } | undefined)?.calendar?.weeks;
  if (!Array.isArray(weeks)) return false;
  return weeks.some((w) => (w.days ?? []).some((d) => typeof d.dateObj === "number" && new Date(d.dateObj).toISOString().slice(0, 10) === date));
}

export type BrowserDeps = {
  store: LimitStore;
  read: typeof readPageOnBoat;
  now(): Date;
  /** For FareHarbor: finds the time to open before the browser starts. Default: the app's own reader. */
  reader?: BokunDeps;
};

export const keepShot = (store: LimitStore, checkId: string, data: Buffer) =>
  // Upstash takes 1 MB per call.
  data.length < 700_000 ? store.setCached(shotKey(checkId), data.toString("base64"), SHOT_SECONDS).then(() => true, () => false) : Promise.resolve(false);

export async function getShot(store: LimitStore, checkId: string): Promise<Buffer | null> {
  const raw = await store.getCached(shotKey(checkId)).catch(() => null);
  return raw ? Buffer.from(String(raw), "base64") : null;
}

export type LatestCheck = { checkId: string; businessName?: string; offer?: string; date: string; people: number; status: string; note?: string; startedAt: string; liveUrl?: string; screenshot?: boolean };
export const setLatest = (store: LimitStore, v: LatestCheck) => store.setCached(LATEST_KEY, JSON.stringify(v), 3600).catch(() => {});
export async function getLatest(store: LimitStore): Promise<LatestCheck | null> {
  const raw: unknown = await store.getCached(LATEST_KEY).catch(() => null);
  if (!raw) return null;
  try {
    return (typeof raw === "string" ? JSON.parse(raw) : raw) as LatestCheck;
  } catch {
    return null;
  }
}

/**
 * Runs the browser visit for a check that answered "checking", and returns the finished answer.
 * `pending` is the answer already stored for this check (status "checking").
 */
export async function runBrowserCheck(pending: Availability, appUrl: string, deps: BrowserDeps): Promise<Availability> {
  const started = deps.now().getTime();
  const checkId = pending.checkId!;
  const found = operatorFor(pending.businessId);
  if (found?.system === "fareharbor") return fareharborVisit(pending, appUrl, deps, found);
  const op = found?.system === "bokun" ? found : null;
  const product = op?.products.find((p) => String(p.id) === pending.offer?.id);
  const plain = op && product ? `https://widgets.bokun.io/online-sales/${op.channel}/experience/${product.id}` : pending.bookingUrl;
  const failed = (why: string, visit?: ReadVisit): Availability => ({
    ...pending,
    status: "could_not_read",
    available: null,
    bookingUrl: plain,
    bookingUrlOpens: `${pending.businessName}'s own booking page. Nothing is filled in.`,
    sourceUrl: plain,
    readAt: deps.now().toISOString(),
    readBy: "browser",
    seconds: (deps.now().getTime() - started) / 1000,
    note: `We could not read ${pending.businessName}'s booking page (${why}), so we do not know if ${pending.date} is free. Check on their own page.`,
    nextStep: "Tell the traveller we do not know, and give bookingUrl.",
    screenshotUrl: visit?.screenshot ? `${appUrl}/api/availability/shot?checkId=${checkId}` : undefined,
  });
  if (!op || !product) return failed("we have no steps for their booking system");

  const slot = await takeBrowserSlot(deps.store);
  if (slot === null) return failed("all 4 of our browsers are busy, try again in a minute");
  const latest: LatestCheck = { checkId, businessName: pending.businessName, offer: pending.offer?.name, date: pending.date, people: pending.people, status: "checking", startedAt: deps.now().toISOString() };
  try {
    await waitForSite(deps.store, "widgets.bokun.io");
    await setLatest(deps.store, latest);
    const job = bokunJob(op, product, pending.date, pending.people, deps.now().toISOString().slice(0, 10));
    const visit = await deps.read({ id: checkId, job, onLive: (liveUrl) => void setLatest(deps.store, { ...latest, liveUrl }) });
    console.log(`[availability] browser ${checkId} ${visit.ms}ms ${visit.status}${visit.reason ? ` ${visit.reason}` : ""} clicks=${visit.clicks.length} refused=${visit.refused.length} blocked=${visit.blockedRequests}`);
    const kept = visit.screenshot ? await keepShot(deps.store, checkId, visit.screenshot) : false;
    const screenshotUrl = kept ? `${appUrl}/api/availability/shot?checkId=${checkId}` : undefined;
    if (visit.status !== "done") {
      const out = { ...failed(visit.reason ?? "their page did not load", visit), screenshotUrl };
      await setLatest(deps.store, { ...latest, status: out.status, note: out.note, screenshot: kept });
      return out;
    }
    const asked = visit.captured.monthQuantity === pending.people;
    // The page may have opened on another month than we counted from: then it never showed the day we asked.
    if (asked && !showsDay(visit.captured.month, pending.date)) {
      const out = { ...failed("their page did not show that day", visit), screenshotUrl };
      await setLatest(deps.store, { ...latest, status: out.status, note: out.note, screenshot: kept });
      return out;
    }
    const read = asked ? summarizeBokunRaw(op, product, pending.date, pending.people, visit.captured.tour, visit.captured.month) : null;
    if (!read) {
      const out = { ...failed(asked ? "their page loaded in a form we could not read" : `their page would not take ${pending.people} people`, visit), screenshotUrl };
      await setLatest(deps.store, { ...latest, status: out.status, note: out.note, screenshot: kept });
      return out;
    }
    const out: Availability = {
      ...pending,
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
      bookingUrlOpens: `${pending.businessName}'s own booking page for this tour. Pick ${pending.date} and ${pending.people} ${pending.people === 1 ? "person" : "people"} there, then pay ${pending.businessName} directly. Findland takes no money.`,
      sourceUrl: job.url,
      readAt: deps.now().toISOString(),
      readBy: "browser",
      fromCache: false,
      screenshotUrl,
      seconds: (deps.now().getTime() - started) / 1000,
      note: read.note,
      nextStep: read.available
        ? "Give the traveller the times, the price and bookingUrl. Seats are not held: say when it was read."
        : "Offer another date from otherFreeDates, or another business.",
    };
    await setLatest(deps.store, { ...latest, status: "done", note: out.note, screenshot: kept });
    return out;
  } finally {
    await freeBrowserSlot(deps.store, slot);
  }
}

/**
 * FareHarbor: the browser opens the operator's own page for one time of the asked day, the address our link
 * gives a traveller, and clicks nothing but the close mark of a notice. The page shows the date, the time and
 * the price of each ticket type. Which time to open comes from the same read the fast path makes.
 */
async function fareharborVisit(pending: Availability, appUrl: string, deps: BrowserDeps, op: FareharborOperator): Promise<Availability> {
  const started = deps.now().getTime();
  const checkId = pending.checkId!;
  const { date, people } = pending;
  const product = op.products.find((p) => String(p.id) === pending.offer?.id);
  const seconds = () => (deps.now().getTime() - started) / 1000;
  const failed = (why: string): Availability => ({
    ...pending,
    status: "could_not_read",
    available: null,
    readAt: deps.now().toISOString(),
    seconds: seconds(),
    note: `We could not read ${pending.businessName}'s booking page (${why}), so we do not know if ${date} is free. Check on their own page.`,
    nextStep: "Tell the traveller we do not know, and give bookingUrl.",
  });
  if (!product) return failed("we do not know this tour");
  const reader = deps.reader ?? { fetch, gate: (site: string) => waitForSite(deps.store, site) };
  const fast = await readFareharbor(op, product, date, people, reader, { price: false }).catch(() => null);
  if (!fast) return failed("their booking system did not answer");
  const base: Availability = {
    ...pending,
    status: "done",
    offer: fast.offer,
    available: fast.available,
    times: fast.times,
    bookingUrl: fast.bookingUrl,
    bookingUrlOpens: fast.bookingUrlOpens ?? `${pending.businessName}'s own booking page for this tour. Nothing is filled in.`,
    sourceUrl: fast.sourceUrl,
    readAt: deps.now().toISOString(),
    readBy: "booking system address",
    fromCache: false,
    seconds: seconds(),
    note: fast.note,
    nextStep: fast.available ? "Give the traveller the times, the price and bookingUrl. Seats are not held: say when it was read." : "Offer another date, or another business.",
  };
  const open = fast.times.find((t) => t.bookingUrl);
  const slotPk = open?.bookingUrl?.match(/\/availability\/(-?\d+)\/book\//)?.[1];
  // Nothing open that day: there is no page for a time to show.
  if (!open?.bookingUrl || !slotPk) return base;

  const slot = await takeBrowserSlot(deps.store);
  if (slot === null) return { ...base, note: `${base.note} All 4 of our browsers were busy, so there is no screenshot.` };
  const latest: LatestCheck = { checkId, businessName: pending.businessName, offer: pending.offer?.name, date, people, status: "checking", startedAt: deps.now().toISOString() };
  try {
    await waitForSite(deps.store, "fareharbor.com");
    await setLatest(deps.store, latest);
    const job: ReadJob = {
      url: open.bookingUrl,
      readPosts: [],
      capture: [
        { name: "slot", pattern: `/items/${product.id}/availabilities/${slotPk}/(\\?|$)` },
        { name: "prices", pattern: `/total-sheets/\\d+/pricing/availabilities/${slotPk}/` },
      ],
      // Their page shows a notice when its background messages are stopped, as ours are. Closing it types nothing.
      steps: [{ do: "click", selector: ".flash-close", why: "close a notice" }],
      // The tour's name, as far as its first mark: the page has drawn the time and its tickets by then.
      waitForText: product.title.split(/[^\p{L}\p{N} ]/u)[0].trim().slice(0, 40),
    };
    const visit = await deps.read({ id: checkId, job, onLive: (liveUrl) => void setLatest(deps.store, { ...latest, liveUrl }) });
    console.log(`[availability] browser ${checkId} ${visit.ms}ms ${visit.status}${visit.reason ? ` ${visit.reason}` : ""} clicks=${visit.clicks.length} refused=${visit.refused.length} blocked=${visit.blockedRequests}`);
    const kept = visit.screenshot ? await keepShot(deps.store, checkId, visit.screenshot) : false;
    const screenshotUrl = kept ? `${appUrl}/api/availability/shot?checkId=${checkId}` : undefined;
    const price = visit.status === "done" ? ticketPrice(visit.captured.slot, visit.captured.prices, people, open.time) : {};
    const out: Availability = {
      ...base,
      ...price,
      currency: price.priceNote ? "EUR" : undefined,
      priceNote: price.priceNote ?? "Their page shows the price after you pick the tickets.",
      sourceUrl: open.bookingUrl,
      readAt: deps.now().toISOString(),
      readBy: visit.status === "done" ? "browser" : "booking system address",
      screenshotUrl,
      seconds: seconds(),
      note: visit.status === "done" ? base.note : `${base.note} The browser could not open their page (${visit.reason ?? "it did not load"}), so there is no screenshot.`,
    };
    await setLatest(deps.store, { ...latest, status: "done", note: out.note, screenshot: kept });
    return out;
  } finally {
    await freeBrowserSlot(deps.store, slot);
  }
}
