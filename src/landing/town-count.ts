import { cache } from "react";
import type { Door } from "@/contracts/door";
import { getServices } from "@/services";
import { placeDoor, readTown, townSlug, type MapDoor } from "@/app/live/town-file";

export type TownDot = { id: string; x: number; y: number; bookable: boolean };
export type TownCount = { town: string; total: number; bookable: number; dots: TownDot[] };

const STORE_TIMEOUT_MS = 3000;
// Half the height of the picture in degrees of latitude: about 4 km each way from the centre.
const HALF_SPAN = 0.035;

async function storedDoors(): Promise<Door[]> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const doors = await Promise.race([
      getServices().store.listDoors(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timeout after ${STORE_TIMEOUT_MS}ms`)), STORE_TIMEOUT_MS);
      }),
    ]);
    return doors;
  } catch (e) {
    console.log(`landing store listDoors ${Date.now() - started}ms error ${(e as Error).message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// The same doors /live counts: the town file, with the store's copy of a door on top.
export async function mergedDoors(): Promise<{ town: string; centre: [number, number] | null; doors: MapDoor[] }> {
  const slug = townSlug(null);
  const [town, stored] = await Promise.all([readTown(slug), storedDoors()]);
  const doors = new Map<string, MapDoor>(town.doors.map((d) => [d.id, d]));
  // Only the town file's own businesses: a stored door the town file does not have (a demo business, or something
  // a stray search left behind) is not listed, counted or placed on the map. A stored copy of a file door still wins.
  for (const d of stored) if (doors.has(d.id)) doors.set(d.id, { ...doors.get(d.id), ...d });
  return {
    town: town.doors[0]?.town ?? slug.charAt(0).toUpperCase() + slug.slice(1),
    centre: town.centre,
    doors: [...doors.values()],
  };
}

const clamp = (n: number) => Math.min(0.98, Math.max(0.02, n));

// One store read per request, however many parts of the page ask.
export const townCount = cache(async (): Promise<TownCount> => {
  const { town, centre, doors } = await mergedDoors();
  const dots: TownDot[] = centre
    ? doors.map((d) => {
        const p = placeDoor(d, centre);
        const east = (p.lng - centre[1]) * Math.cos((centre[0] * Math.PI) / 180);
        const north = p.lat - centre[0];
        return {
          id: d.id,
          x: clamp(0.5 + east / (2 * HALF_SPAN)),
          y: clamp(0.5 - north / (2 * HALF_SPAN)),
          bookable: d.status === "claimed",
        };
      })
    : [];
  return { town, total: doors.length, bookable: doors.filter((d) => d.status === "claimed").length, dots };
});
