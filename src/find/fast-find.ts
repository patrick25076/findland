import { DoorSchema, type Door } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import type { Store } from "@/contracts/store";
import { TOWN_KINDS } from "@/town/kinds";
import { TownDoorSchema, type TownDoor } from "@/town/town";
import rovaniemi from "../../data/towns/rovaniemi.json";
import { LAPLAND_FILES, lapDoors } from "@/lapland/files";
import { laplandTown, laplandTownInText } from "@/lapland/towns";

// Where find_businesses gets its doors, fastest source first:
// 1. the prebuilt town file, matched by kind of business and words in the query (no network),
// 2. doors already in the shared store (they win over the file: an owner may have claimed one),
// 3. a live Keenable build, only when 1 and 2 give fewer than MIN_BEFORE_LIVE doors.
// A live build is remembered for 15 minutes as a list of door ids. The doors themselves are always
// read fresh from the store, so a door claimed a second ago shows as claimed.

export type FindCache = {
  getCached(key: string): Promise<string | null>;
  setCached(key: string, value: string, seconds: number): Promise<void>;
};

export type FastFindDeps = { store: Store; doorBuilder: DoorBuilder; cache: FindCache };

export type Found = { door: Door; score: number; inStore: boolean };

export const MIN_BEFORE_LIVE = 3;
export const LIVE_CACHE_SECONDS = 15 * 60;
const LIVE_MAX = 5;


// Words a guest uses that the kind's own search words do not cover.
const EXTRA_KIND_WORDS: Record<string, string> = {
  plumber: "plumber plumbing pipe leak drain putki vuoto",
  electrician: "electrician electric sähkö",
  "car repair": "garage mechanic",
  hairdresser: "haircut barber parturi",
  guesthouse: "cabin cottage hotel",
  "ski rental": "skis snowboard",
  taxi: "transfer cab",
};

function words(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
}

const KIND_WORDS = new Map(
  TOWN_KINDS.map((k) => [k.kind, words([k.kind, ...k.queries, EXTRA_KIND_WORDS[k.kind] ?? ""].join(" "))]),
);

// "plumber" and "plumbing", "husky" and "huskies" count as the same word.
function same(a: string, b: string) {
  if (a.startsWith(b) || b.startsWith(a)) return true;
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n >= Math.max(4, Math.min(a.length, b.length) - 2);
}

const parsed = new Map<string, TownDoor[]>();

// Rovaniemi has its own file; a Lapland town reads its file from src/lapland/files.ts.
function townFile(slug: string): TownDoor[] {
  if (slug !== "rovaniemi") return lapDoors(LAPLAND_FILES[slug]);
  let doors = parsed.get(slug);
  if (!doors) {
    doors = rovaniemi.doors.flatMap((d: unknown) => {
      const p = TownDoorSchema.safeParse(d);
      return p.success ? [p.data] : [];
    });
    parsed.set(slug, doors);
  }
  return doors;
}

// Drops the map fields (kind, lat, lng, logo) so the store gets a plain door.
const plainDoor = (d: TownDoor): Door => DoorSchema.parse(d);

export function townOf(town?: string) {
  return laplandTown(town)?.key ?? (town?.split(",")[0].trim().toLowerCase() || undefined);
}

export function liveCacheKey(query: string, town?: string) {
  return `find:${words(query).sort().join("+")}|${townOf(town) ?? ""}`;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// include: ids that belong in the list whatever the words say (kn1: businesses whose tags match the filters).
export async function fastFind(input: { query: string; town?: string; include?: Set<string> }, deps: FastFindDeps): Promise<Found[]> {
  const started = performance.now();
  // With no town given, a Lapland town named in the question is the town.
  const town = townOf(input.town) ?? townOf(laplandTownInText(input.query)?.key);
  const lapland = town !== undefined && town !== "rovaniemi" && laplandTown(town)?.key === town;
  const townWords = new Set(town ? words(town) : []);
  const nameWords = (w: string) => townWords.has(w) || (lapland && laplandTown(w)?.key === town);
  const all = words(input.query);
  const q = all.some((w) => !nameWords(w)) ? all.filter((w) => !nameWords(w)) : all;

  const kindHits = new Map<string, number>();
  for (const [kind, kw] of KIND_WORDS) {
    const hits = q.filter((w) => kw.some((k) => same(w, k))).length;
    if (hits > 0) kindHits.set(kind, hits);
  }
  const best = Math.max(0, ...kindHits.values());
  const kindWords = [...kindHits].filter(([, n]) => n === best).flatMap(([kind]) => KIND_WORDS.get(kind) ?? []);

  const score = (door: Door, kind?: string) => {
    const hay = words([door.name, ...door.offers.map((o) => o.name), ...door.facts.map((f) => f.value)].join(" "));
    const has = (w: string) => hay.some((h) => same(h, w));
    return (kind ? (kindHits.get(kind) ?? 0) * 10 : 0) + q.filter(has).length * 2 + (kindWords.some(has) ? 1 : 0);
  };

  const fromFile = townFile(town ?? "rovaniemi");
  const stored = await deps.store.listDoors().catch((e: unknown) => {
    console.log(`find store listDoors error ${message(e)}`);
    return [] as Door[];
  });
  const storedById = new Map(stored.map((d) => [d.id, d]));

  const found = new Map<string, Found>();
  for (const t of fromFile) {
    const door = storedById.get(t.id) ?? plainDoor(t);
    const s = score(door, t.kind) || (input.include?.has(door.id) ? 1 : 0);
    if (s > 0) found.set(door.id, { door, score: s, inStore: storedById.has(t.id) });
  }
  for (const door of stored) {
    if (found.has(door.id)) continue;
    const doorKey = laplandTown(door.town)?.key;
    if (town ? (lapland ? doorKey !== town : door.town.toLowerCase() !== town) : doorKey) continue;
    const s = score(door) || (input.include?.has(door.id) ? 1 : 0);
    if (s > 0) found.set(door.id, { door, score: s, inStore: true });
  }
  const fromFileAndStore = found.size;

  let live = "not needed";
  if (found.size < MIN_BEFORE_LIVE && !lapland) {
    const key = liveCacheKey(input.query, input.town);
    const cached = await deps.cache.getCached(key).catch(() => null);
    if (cached !== null) {
      live = "cached";
      for (const id of JSON.parse(cached) as string[]) {
        const door = storedById.get(id);
        if (door && !found.has(id)) found.set(id, { door, score: score(door) + 1, inStore: true });
      }
    } else {
      const search = [input.query, input.town].filter(Boolean).join(" ");
      const t0 = performance.now();
      try {
        const built = await deps.doorBuilder.find(search, LIVE_MAX);
        live = `built ${built.length} in ${Math.round(performance.now() - t0)}ms`;
        for (const b of built) {
          const door = storedById.get(b.id) ?? b;
          if (!found.has(door.id)) found.set(door.id, { door, score: score(door) + 1, inStore: storedById.has(b.id) });
        }
        await deps.cache
          .setCached(key, JSON.stringify(built.map((d) => d.id)), LIVE_CACHE_SECONDS)
          .catch((e: unknown) => console.log(`find cache set error ${message(e)}`));
      } catch (e) {
        live = `error ${message(e)}`;
      }
    }
  }

  console.log(
    `find "${input.query}" town=${town ?? "-"} ${Math.round(performance.now() - started)}ms ` +
      `file+store=${fromFileAndStore} total=${found.size} live: ${live}`,
  );
  return [...found.values()];
}
