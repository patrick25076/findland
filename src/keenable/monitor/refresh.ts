import { DoorSchema, type Door, type Offer } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { DEMO_DOOR_ID, getDemoPrice } from "@/keenable/monitor/demo-price";
import { readOffers } from "@/keenable/monitor/read-offers";
import { FakeWatcher, KeenableWatcher, type PageWatcher } from "@/keenable/monitor/watcher";
import { isReal } from "@/services";
import { sharedStore as store } from "@/store/shared";

const g = globalThis as typeof globalThis & { __pageWatcher?: PageWatcher };
function watcher(): PageWatcher {
  return (g.__pageWatcher ??= isReal("doorBuilder") ? new KeenableWatcher() : new FakeWatcher());
}

/** The page the door's offers came from, else its website. */
export function watchedUrl(door: Door): string | undefined {
  return door.facts.find((f) => f.about === "offer")?.sourceUrl ?? door.website;
}

async function load(doorId: string): Promise<Door> {
  const door = await store.getDoor(doorId);
  if (!door) throw new Error(`door ${doorId} not found`);
  return door;
}

/** Starts one page monitor on a claimed door. Safe to call twice: a door keeps its first monitor. */
export async function watchDoor(doorId: string): Promise<Door> {
  const door = await load(doorId);
  if (door.monitorId) return door;
  if (door.status === "unclaimed") throw new Error(`${door.name} is not claimed yet`);
  const url = watchedUrl(door);
  if (!url) throw new Error(`${door.name} has no page to watch`);
  const m = await watcher().start(doorId, url);
  const next = DoorSchema.parse({
    ...door,
    monitorId: m.monitorId,
    pageVersion: m.version ?? undefined,
    pageFetchedAt: m.fetchedAt ?? undefined,
  });
  await store.saveDoor(next);
  await store.log({ kind: "door", doorId, text: `Keenable now watches ${url} for ${door.name}` });
  return next;
}

function priceChanges(before: Offer[], after: Offer[]): string[] {
  const old = new Map(before.map((o) => [o.name.toLowerCase(), o.price]));
  return after
    .filter((o) => old.has(o.name.toLowerCase()) && old.get(o.name.toLowerCase()) !== o.price)
    .map((o) => `${o.name} ${old.get(o.name.toLowerCase()) ?? "no price"} to ${o.price ?? "no price"}`);
}

export type RefreshResult = {
  changed: boolean;
  summary: string;
  version: number | null;
  fetchedAt: string | null;
  offers: Offer[];
};

/** Runs the door's monitor now. When Keenable reports a change, rereads the page and rewrites the door's offers. */
export async function refreshDoor(doorId: string): Promise<RefreshResult> {
  const door = await load(doorId);
  if (!door.monitorId) throw new Error(`${door.name} is not watched yet`);
  const url = watchedUrl(door)!;
  const run = await watcher().runNow(door.monitorId);
  const newer = run.version != null && door.pageVersion != null && run.version > door.pageVersion;
  const changed = run.changed || newer;

  let next: Door = {
    ...door,
    pageVersion: run.version ?? door.pageVersion,
    pageFetchedAt: run.fetchedAt ?? door.pageFetchedAt,
  };
  let summary = "page checked, no change";
  if (changed) {
    const page = await readOffers(url);
    const readAt = new Date().toISOString();
    const offerFacts: Fact[] = page.offers.map((o) => ({
      about: "offer",
      value: o.price ? `${o.name}, ${o.price}` : o.name,
      sourceUrl: url,
      readAt,
    }));
    const kept = door.facts.filter((f) => !(f.about === "offer" && f.sourceUrl === url));
    const ours = priceChanges(door.offers, page.offers);
    summary = [ours.join(", "), run.summary].filter(Boolean).join(". ") || "the page changed";
    next = { ...next, offers: page.offers.length ? page.offers : door.offers, facts: [...offerFacts, ...kept] };
    await store.log({ kind: "door", doorId, text: `profile updated: ${summary}` });
  } else {
    await store.log({ kind: "door", doorId, text: `Keenable checked ${door.name}: no change on the page` });
  }
  await store.saveDoor(DoorSchema.parse(next));
  return { changed, summary, version: next.pageVersion ?? null, fetchedAt: next.pageFetchedAt ?? null, offers: next.offers };
}

/** What the page said for a booking made now: the monitor version current on the door. */
export function pageReceipt(door: Door): { pageVersion?: number; pageFetchedAt?: string } {
  return { pageVersion: door.pageVersion, pageFetchedAt: door.pageFetchedAt };
}

export const DEMO_LABEL = "Findland demo business";
export const DEMO_HOURS = "Every day 7:00 to 24:00";

/** Reads the demo business's page (by Keenable) into an unclaimed door. Saves nothing. */
export async function readDemoDoor(origin: string): Promise<Door> {
  const url = `${origin}/demo-business`;
  const readAt = new Date().toISOString();
  let name = "Koski Plumbing";
  let offers: Offer[];
  let favicon: string | undefined;
  if (isReal("doorBuilder")) {
    const page = await readOffers(url);
    name = page.name ?? name;
    offers = page.offers;
    favicon = page.favicon;
  } else {
    offers = [
      { name: "Leak repair, call-out", price: `€${await getDemoPrice()}` },
      { name: "Drain cleaning", price: "€120" },
      { name: "Husky safari, 2 hours, per person", price: "€95" },
      { name: "Northern lights evening tour, 3 hours, per person", price: "€85" },
    ];
  }
  // The label travels with the name, so every screen and every assistant sees it is ours.
  if (!/demo business/i.test(name)) name = `${name} (${DEMO_LABEL})`;
  const fact = (about: string, value: string): Fact => ({ about, value, sourceUrl: url, readAt });
  return DoorSchema.parse({
    id: DEMO_DOOR_ID,
    name,
    town: "Rovaniemi",
    website: url,
    offers,
    hours: DEMO_HOURS,
    email: "bookings@findland.app",
    bookingMethod: "email",
    status: "unclaimed",
    facts: [
      fact("name", name),
      ...offers.map((o) => fact("offer", o.price ? `${o.name}, ${o.price}` : o.name)),
      fact("hours", DEMO_HOURS),
      fact("bookingMethod", "email: Book by email, we answer within the hour."),
      ...(favicon ? [fact("logo", favicon)] : []),
    ],
  });
}

/** Builds the demo business's door from its page, unclaimed. Replaces an old copy. */
export async function buildDemoDoor(origin: string): Promise<Door> {
  const door = await readDemoDoor(origin);
  await store.saveDoor(door);
  await store.log({ kind: "door", doorId: door.id, text: `${door.name}: door built from ${door.website}` });
  return door;
}
