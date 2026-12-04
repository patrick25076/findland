import { z } from "zod";
import { PLACES, findPlace } from "@/aurora/facts";
import { loadAurora } from "@/aurora/load";
import { buildOutlook, buildSeason } from "@/aurora/outlook";
import type { AuroraData } from "@/aurora/sources";
import { auroraTours, darkSpots } from "@/aurora/town";

export const AuroraInput = z.object({
  place: z.string().optional().describe("Place in Finnish Lapland. Default Rovaniemi"),
  nights: z.number().int().min(1).max(7).optional().describe("How many nights from tonight, 1 to 7. Default 3. Past the third night only a rough outlook exists"),
});

export type AuroraDeps = { load: typeof loadAurora; now: () => number; tours: typeof auroraTours; spots: typeof darkSpots };
const defaults: AuroraDeps = { load: loadAurora, now: () => Date.now(), tours: auroraTours, spots: darkSpots };

// Read-only. The northern lights outlook for the next nights, with the season answer and where every number came from.
export async function auroraOutlook(input: z.infer<typeof AuroraInput>, deps: Partial<AuroraDeps> = {}) {
  const d = { ...defaults, ...deps };
  const place = findPlace(input.place);
  if (!place) return { error: `No aurora outlook for "${input.place}" yet. Known places: ${PLACES.map((p) => p.name).join(", ")}.` };
  const nowMs = d.now();
  const [data, tours, spots] = await Promise.all([
    d.load(place) as Promise<AuroraData>,
    d.tours(place).catch(() => ({ count: 0, tours: [], note: "The tour data could not be read." })),
    d.spots(place).catch(() => ({ spots: [], note: "The outdoor data could not be read." })),
  ]);
  return { ...buildOutlook(place, data, nowMs, input.nights ?? 3), tours, darkSpots: spots, season: buildSeason(place, nowMs) };
}
