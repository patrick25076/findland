import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

// Public outdoor places (ski tracks, trails, rinks, viewpoints) from Lipas, the national register of sports and
// outdoor facilities (CC BY 4.0). Information only: they are not businesses, cannot be claimed and cannot be booked.
// Built once by `pnpm town:lipas rovaniemi` into data/towns/<town>.outdoor.json.

export const OutdoorPlaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.literal("outdoor"),
  type: z.string(),
  typeCode: z.number().int(),
  lat: z.number(),
  lng: z.number(),
  address: z.string().optional(),
  website: z.string().optional(),
  phone: z.string().optional(),
  lengthKm: z.number().optional(),
  lit: z.boolean().optional(),
  bookable: z.literal(false),
  source: z.literal("lipas"),
  sourceUrl: z.url(),
  readAt: z.iso.datetime({ offset: true }),
});
export type OutdoorPlace = z.infer<typeof OutdoorPlaceSchema>;

export const OutdoorFileSchema = z.object({
  town: z.string(),
  source: z.string(),
  licence: z.string(),
  builtAt: z.iso.datetime({ offset: true }),
  places: z.array(OutdoorPlaceSchema),
});
export type OutdoorFile = z.infer<typeof OutdoorFileSchema>;

const loaded = new Map<string, OutdoorFile | null>();

export async function readOutdoor(slug: string): Promise<OutdoorFile | null> {
  const s = slug.toLowerCase().trim();
  if (!/^[a-z0-9-]{1,40}$/.test(s)) return null;
  if (loaded.has(s)) return loaded.get(s) ?? null;
  try {
    const raw = await readFile(path.join(process.cwd(), "data", "towns", `${s}.outdoor.json`), "utf8");
    const file = OutdoorFileSchema.parse(JSON.parse(raw));
    loaded.set(s, file);
    return file;
  } catch {
    loaded.set(s, null);
    return null;
  }
}

export async function outdoorSummary(slug: string) {
  const f = await readOutdoor(slug);
  if (!f) return null;
  const byType: Record<string, number> = {};
  for (const p of f.places) byType[p.type] = (byType[p.type] ?? 0) + 1;
  return { count: f.places.length, byType, source: f.source, licence: f.licence, builtAt: f.builtAt, bookable: false };
}

// Words a guest might use, mapped to the Lipas types they mean.
const WORDS: [RegExp, RegExp][] = [
  [/ski|xc|cross.?country|hiihto|latu/, /ski|skiing/i],
  [/trail|hike|hiking|walk|nature|retk/, /hiking|walking|nature trail|jogging|lean-to|recreational/i],
  [/skat|\bice\b|rink|luistel/, /ice-skating|rink/i],
  [/view|tower|lookout|observ|näköala/, /observation tower/i],
  [/swim|beach|winter swim|avanto|ice swim|uima/, /swimming|beach/i],
  [/bike|biking|cycl|fat ?bike|pyöräil/, /biking|cycling/i],
  [/snowmobile|moottorikelk/, /snowmobile/i],
  [/fire|lean|laavu|kota|shelter|campfire/, /lean-to/i],
  [/sled|toboggan|pulka/, /sledding/i],
  [/climb|kiipe/, /climbing/i],
  [/disc ?golf|frisbee/, /disc golf/i],
];

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

export const CENTRE: Record<string, { lat: number; lng: number }> = { rovaniemi: { lat: 66.5039, lng: 25.7294 } };

// Places that match the words (any type when no word matches), nearest to the town centre first.
export async function findOutdoor(town: string, query?: string, limit = 10) {
  const slug = town.toLowerCase().trim();
  const f = await readOutdoor(slug);
  if (!f) return null;
  const q = (query ?? "").toLowerCase();
  const types = WORDS.filter(([w]) => w.test(q)).map(([, t]) => t);
  const centre = CENTRE[slug] ?? { lat: f.places[0]?.lat ?? 0, lng: f.places[0]?.lng ?? 0 };
  const hits = f.places
    .filter((p) => types.length === 0 || types.some((t) => t.test(p.type)) || (q.length > 2 && p.name.toLowerCase().includes(q)))
    .map((p) => ({ ...p, kmFromCentre: Math.round(km(centre, p) * 10) / 10 }))
    .sort((a, b) => a.kmFromCentre - b.kmFromCentre);
  return { town: f.town, source: f.source, licence: f.licence, total: hits.length, places: hits.slice(0, limit) };
}
