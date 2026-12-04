import { z } from "zod";
import { PLACES, findPlace } from "@/aurora/facts";
import { loadAurora } from "@/aurora/load";
import { buildOutlook, buildSeason, local } from "@/aurora/outlook";
import { defaultPlacesDeps, tourPlaces, type PlacesNight } from "@/aurora/places";
import type { AuroraData } from "@/aurora/sources";
import { auroraTours, darkSpots } from "@/aurora/town";

export const AuroraInput = z.object({
  place: z.string().optional().describe("Place in Finnish Lapland. Default Rovaniemi"),
  nights: z.number().int().min(1).max(7).optional().describe("How many nights from tonight, 1 to 7. Default 3. Past the third night only a rough outlook exists"),
  people: z.number().int().min(1).max(30).optional().describe("How many people want a tour, for the check of free places tonight and tomorrow. Default 2"),
});

export type AuroraDeps = {
  load: typeof loadAurora;
  now: () => number;
  tours: typeof auroraTours;
  spots: typeof darkSpots;
  places: (nights: PlacesNight[], people: number) => ReturnType<typeof tourPlaces>;
};
// The tool waits up to 6 seconds for a first read of the calendars. Later calls answer from the stored read.
const defaults: AuroraDeps = {
  load: loadAurora,
  now: () => Date.now(),
  tours: auroraTours,
  spots: darkSpots,
  places: (nights, people) => tourPlaces(nights, people, defaultPlacesDeps(6000)),
};

// Read-only. The northern lights outlook for the next nights, with the season answer and where every number came from.
export async function auroraOutlook(input: z.infer<typeof AuroraInput>, deps: Partial<AuroraDeps> = {}) {
  const d = { ...defaults, ...deps };
  const place = findPlace(input.place);
  if (!place) return { error: `No aurora outlook for "${input.place}" yet. Known places: ${PLACES.map((p) => p.name).join(", ")}.` };
  const nowMs = d.now();
  const today = local(nowMs).date;
  const [data, tours, spots] = await Promise.all([
    d.load(place) as Promise<AuroraData>,
    d.tours(place).catch(() => ({ count: 0, tours: [], note: "The tour data could not be read." })),
    d.spots(place).catch(() => ({ spots: [], note: "The outdoor data could not be read." })),
  ]);
  const outlook = buildOutlook(place, data, nowMs, input.nights ?? 3);
  // Tonight and tomorrow, as the dates a tour departs on. After midnight "tonight" began yesterday: that tour has left.
  const tourNights = [0, 1]
    .map((i) => {
      const noon = Date.parse(`${outlook.nights[0].night}T12:00:00Z`) + i * 86_400_000;
      return { date: new Date(noon).toISOString().slice(0, 10), label: i === 0 ? "Tonight" : "Tomorrow night" };
    })
    .filter((n) => n.date >= today);
  const placesNow = place.hasTownData
    ? await d.places(tourNights, input.people ?? 2).catch(() => ({ status: "none" as const, line: "The check of free places failed. Use the list below and the operators' own pages." }))
    : undefined;
  return { ...outlook, tours: { placesTonightAndTomorrow: placesNow, ...tours }, darkSpots: spots, season: buildSeason(place, nowMs) };
}
