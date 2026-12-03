import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { DoorSchema, type Door } from "@/contracts/door";

export type MapDoor = Door & { lat?: number; lng?: number; logo?: string; kind?: string; placed?: string };

const TownDoorSchema = DoorSchema.extend({
  lat: z.number().optional(),
  lng: z.number().optional(),
  logo: z.string().optional(),
  kind: z.string().optional(),
  placed: z.string().optional(),
});

const CENTRES: Record<string, [number, number]> = {
  rovaniemi: [66.5039, 25.7294],
};

export function townSlug(raw: string | null): string {
  const s = (raw ?? process.env.LIVE_TOWN ?? "rovaniemi").toLowerCase().trim();
  return /^[a-z0-9-]{1,40}$/.test(s) ? s : "rovaniemi";
}

function unwrap(item: unknown): unknown {
  if (item && typeof item === "object" && "door" in item) {
    const { door, ...rest } = item as { door: object };
    return { ...door, ...rest };
  }
  return item;
}

const warned = new Set<string>();

type TownOnMap = { doors: MapDoor[]; centre: [number, number] | null };
const parsed = new Map<string, { mtimeMs: number; town: TownOnMap }>();

// The map shows the merged town (Keenable doors plus OpenStreetMap places, built by `pnpm town:osm`)
// when it exists, and the Keenable town file when it does not.
async function townPath(slug: string): Promise<{ file: string; mtimeMs: number }> {
  const merged = path.join(process.cwd(), "data", "towns", `${slug}.merged.json`);
  try {
    return { file: merged, mtimeMs: (await stat(merged)).mtimeMs };
  } catch {
    const file = path.join(process.cwd(), "data", "towns", `${slug}.json`);
    return { file, mtimeMs: (await stat(file)).mtimeMs };
  }
}

// Tour and activity operators found with Keenable SELECT (task tours1, `scripts/tours/`). `doors` are
// businesses the town file does not have. `updates` are fresher values for doors it has, by door id.
async function toursFile(slug: string): Promise<{ mtimeMs: number; doors: unknown[]; updates: Record<string, object> }> {
  const file = path.join(process.cwd(), "data", "towns", `${slug}.tours.json`);
  try {
    const { mtimeMs } = await stat(file);
    const raw = JSON.parse(await readFile(file, "utf8"));
    return { mtimeMs, doors: Array.isArray(raw?.doors) ? raw.doors : [], updates: raw?.updates ?? {} };
  } catch {
    return { mtimeMs: 0, doors: [], updates: {} };
  }
}

export async function readTown(slug: string): Promise<TownOnMap> {
  const started = Date.now();
  try {
    const { file, mtimeMs: townMs } = await townPath(slug);
    const tours = await toursFile(slug);
    const mtimeMs = townMs + tours.mtimeMs;
    const hit = parsed.get(file);
    if (hit && hit.mtimeMs === mtimeMs) return hit.town;
    const raw = JSON.parse(await readFile(file, "utf8"));
    const items: unknown[] = Array.isArray(raw) ? raw : Array.isArray(raw?.doors) ? raw.doors : [];
    const have = new Set<string>();
    const doors = [...items, ...tours.doors].flatMap((i) => {
      const item = unwrap(i) as { id?: string };
      const update = item?.id ? tours.updates[item.id] : undefined;
      const p = TownDoorSchema.safeParse(update ? { ...item, ...update } : item);
      if (!p.success || have.has(p.data.id)) return [];
      have.add(p.data.id);
      return [p.data];
    });
    const centre =
      Array.isArray(raw?.centre) && raw.centre.length === 2
        ? (raw.centre as [number, number])
        : (CENTRES[slug] ?? null);
    const town = { doors, centre };
    parsed.set(file, { mtimeMs, town });
    return town;
  } catch (e) {
    if (warned.has(slug)) return { doors: [], centre: CENTRES[slug] ?? null };
    warned.add(slug);
    console.log(`town file ${slug} ${Date.now() - started}ms error ${(e as Error).message}`);
    return { doors: [], centre: CENTRES[slug] ?? null };
  }
}

// Doors with no coordinates sit on a small ring around the centre, always in the same place.
export function placeDoor(door: MapDoor, centre: [number, number]): { lat: number; lng: number } {
  if (typeof door.lat === "number" && typeof door.lng === "number") return { lat: door.lat, lng: door.lng };
  let h = 0;
  for (const c of door.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const angle = (h % 360) * (Math.PI / 180);
  const r = 0.004 + (((h >>> 9) % 100) / 100) * 0.01;
  return {
    lat: centre[0] + r * Math.sin(angle),
    lng: centre[1] + (r * Math.cos(angle)) / Math.cos((centre[0] * Math.PI) / 180),
  };
}

export function logoOf(door: MapDoor): string | undefined {
  return door.logo ?? door.facts.find((f) => f.about === "logo")?.value;
}
