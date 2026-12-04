import { z } from "zod";
import { PLACES, findPlace } from "@/aurora/facts";
import { loadAurora } from "@/aurora/load";
import { buildOutlook, buildSeason } from "@/aurora/outlook";
import type { AuroraData } from "@/aurora/sources";

export const AuroraInput = z.object({
  place: z.string().optional().describe("Place in Finnish Lapland. Default Rovaniemi"),
  nights: z.number().int().min(1).max(7).optional().describe("How many nights from tonight, 1 to 7. Default 3. Past the third night only a rough outlook exists"),
});

export type AuroraDeps = { load: typeof loadAurora; now: () => number };
const defaults: AuroraDeps = { load: loadAurora, now: () => Date.now() };

// Read-only. The northern lights outlook for the next nights, with the season answer and where every number came from.
export async function auroraOutlook(input: z.infer<typeof AuroraInput>, deps: AuroraDeps = defaults) {
  const place = findPlace(input.place);
  if (!place) return { error: `No aurora outlook for "${input.place}" yet. Known places: ${PLACES.map((p) => p.name).join(", ")}.` };
  const nowMs = deps.now();
  const data: AuroraData = await deps.load(place);
  return { ...buildOutlook(place, data, nowMs, input.nights ?? 3), season: buildSeason(place, nowMs) };
}
