import type { Door } from "@/contracts/door";
import { KeenableDoorBuilder } from "@/doors/keenable-door-builder";
import { search } from "@/keenable/client";
import { geocodePlace, geocodeTown, nearCentre, type Point } from "@/town/geocode";
import type { Kind } from "@/town/kinds";
import { limitKeenable } from "@/town/rate-limit";
import { TownDoorSchema, type TownDoor, type TownEvent } from "@/town/town";

// Resellers, directories, media and public bodies: none of them is the business's own site.
const NOT_OWN_SITE = [
  "cards.keenable.ai", "keenable.ai",
  "tripadvisor", "getyourguide", "viator", "visitrovaniemi", "visitfinland", "visitlapland", "lapland.fi",
  "booking.com", "expedia", "klook", "trivago", "airbnb", "hotels.com", "agoda", "kayak", "lonelyplanet",
  "civitatis", "musement", "tiqets", "headout", "bokun", "fareharbor.com", "hostelworld", "momondo",
  "skyscanner", "rome2rio", "nordicvisitor", "tour-radar", "tourradar", "guidetoeurope",
  "facebook.com", "instagram.com", "youtube.com", "tiktok.com", "linkedin.com", "x.com", "twitter.com",
  "pinterest", "wikipedia.org", "wikitravel", "wikivoyage", "reddit.com", "google.", "yelp.", "foursquare",
  "fonecta", "finder.fi", "urakkamaailma", "asiakastieto", "kauppalehti", "yrityshaku", "092.fi", "eniro",
  "palvelukartta", "oikotie", "tori.fi", "duunitori", "kotikokki", "eat.fi", "ravintolat.fi", "fresha",
  "timma.fi", "varaaheti", "vello.fi", "slotti", "bookla", "hairlist", "rovaniemi.fi", "yle.fi",
  "lapinkansa", "hs.fi", "iltalehti", "is.fi", "mtvuutiset", "suomi.fi", "ytj.fi", "prh.fi", "theculturetrip",
  "timeout.com", "medium.com", "blogspot", "wordpress.com", "santaclausvillage.info", "uber.com", "bolt.eu",
  "trip.com", "lastminute", "maps.apple.com", "infobel", "marriott", "fixmera", "venuu", "booksalon",
  "getfromairport", "kontakto", "infoweb", "yritys", "rekisteri",
];

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

export function isOwnSite(url: string): boolean {
  try {
    const host = hostOf(url);
    if (host.startsWith("visit")) return false;
    return !NOT_OWN_SITE.some((bad) =>
      /\.[a-z]+$/.test(bad) ? host === bad || host.endsWith(`.${bad}`) : host.includes(bad),
    );
  } catch {
    return false;
  }
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  });
  await Promise.all(workers);
}

type Site = { url: string; kind: string };

export type BuildOptions = {
  town: string;
  kinds: Kind[];
  perKind: number;
  maxDoors?: number;
  concurrency?: number;
};

async function findSites(town: string, kinds: Kind[], perKind: number, maxDoors: number): Promise<Site[]> {
  const byKind = new Map<string, string[]>();
  await pool(
    kinds.flatMap((k) => k.queries.map((q) => ({ kind: k.kind, q }))),
    4,
    async ({ kind, q }) => {
      try {
        const results = await search(`${q} ${town}`, { maxResults: 15 });
        byKind.set(kind, [...(byKind.get(kind) ?? []), ...results.map((r) => r.url)]);
      } catch {
        // A failed search costs this kind some doors, never the whole town.
      }
    },
  );
  const hosts = new Set<string>();
  const perKindSites = kinds.map((k) => {
    const out: Site[] = [];
    for (const url of byKind.get(k.kind) ?? []) {
      if (out.length >= perKind || !isOwnSite(url)) continue;
      const h = hostOf(url);
      if (hosts.has(h)) continue;
      hosts.add(h);
      out.push({ url, kind: k.kind });
    }
    return out;
  });
  // Round robin over kinds, so a small town still shows every kind of business.
  const sites: Site[] = [];
  for (let i = 0; sites.length < maxDoors && perKindSites.some((s) => s[i]); i++) {
    for (const s of perKindSites) if (s[i] && sites.length < maxDoors) sites.push(s[i]);
  }
  return sites;
}

function inTown(door: Door, town: string): boolean {
  const t = town.toLowerCase();
  const where = door.facts.filter((f) => f.about === "town" || f.about === "area").map((f) => f.value.toLowerCase());
  return where.length === 0 || where.some((w) => w.includes(t));
}

function toTownDoor(door: Door, town: string, kind: string, spot: Point, placed: TownDoor["placed"]): TownDoor {
  const logo = door.facts.find((f) => f.about === "logo")?.value;
  return TownDoorSchema.parse({
    ...door,
    town: door.town || town,
    kind,
    lat: Number(spot.lat.toFixed(6)),
    lng: Number(spot.lng.toFixed(6)),
    placed,
    ...(logo ? { logo } : {}),
  });
}

/** Builds every business of one town into doors. Yields one event per door as it lands. */
export async function* buildTown(opts: BuildOptions): AsyncGenerator<TownEvent> {
  limitKeenable();
  const started = performance.now();
  const town = opts.town.charAt(0).toUpperCase() + opts.town.slice(1);
  const centre = await geocodeTown(town);
  if (!centre) {
    yield { type: "error", message: `Could not find ${town} on the map` };
    return;
  }
  const sites = await findSites(town, opts.kinds, opts.perKind, opts.maxDoors ?? Infinity);
  yield { type: "start", town, centre, sites: sites.length };

  const events: TownEvent[] = [];
  let wake: (() => void) | undefined;
  const push = (e: TownEvent) => {
    events.push(e);
    wake?.();
  };

  const builder = new KeenableDoorBuilder();
  const names = new Set<string>();
  let built = 0;
  let finished = false;
  const done = pool(sites, opts.concurrency ?? 3, async (site) => {
    try {
      const door = await builder.buildFromSite(site.url).catch(async (err: Error) => {
        // The 10 per second limit is shared with the whole team: one wait and one retry.
        if (!/429|rate limit/i.test(err.message)) throw err;
        await new Promise((r) => setTimeout(r, 1500));
        return builder.buildFromSite(site.url);
      });
      if (!inTown(door, town)) return push({ type: "skip", site: site.url, reason: "not in this town" });
      const key = door.name.toLowerCase();
      if (names.has(key)) return push({ type: "skip", site: site.url, reason: "same business twice" });
      names.add(key);
      const hit = await geocodePlace([`${door.name}, ${town}`], centre);
      const spot = hit ?? nearCentre(door.id, centre);
      const td = toTownDoor(door, town, site.kind, spot, hit ? "geocoded" : "near-centre");
      built++;
      push({ type: "door", id: td.id, name: td.name, kind: td.kind, lat: td.lat, lng: td.lng, bookingMethod: td.bookingMethod, door: td });
    } catch (err) {
      push({ type: "skip", site: site.url, reason: (err as Error).message });
    }
  }).then(() => {
    finished = true;
    wake?.();
  });

  while (!finished || events.length) {
    if (events.length) {
      yield events.shift()!;
      continue;
    }
    await new Promise<void>((r) => (wake = r));
    wake = undefined;
  }
  await done;
  yield { type: "done", town, doors: built, seconds: Math.round((performance.now() - started) / 100) / 10 };
}
