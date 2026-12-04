import { z } from "zod";
import { PLACES, findPlace } from "@/aurora/facts";
import { loadAurora } from "@/aurora/load";
import { buildOutlook, buildSeason, local } from "@/aurora/outlook";
import { defaultPlacesDeps, tourPlaces, type PlacesNight } from "@/aurora/places";
import type { AuroraData } from "@/aurora/sources";
import { auroraTours, darkSpots } from "@/aurora/town";
import { metWeather, type SpotWeather } from "@/spot/cloud";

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
  /** A second cloud forecast (MET Norway) for the same place, to say when it disagrees with FMI's. */
  met: (lat: number, lng: number) => Promise<SpotWeather | null>;
};
// The tool waits up to 6 seconds for a first read of the calendars. Later calls answer from the stored read.
const defaults: AuroraDeps = {
  load: loadAurora,
  now: () => Date.now(),
  tours: auroraTours,
  spots: darkSpots,
  places: (nights, people) => tourPlaces(nights, people, defaultPlacesDeps(6000)),
  met: metWeather,
};

// Read-only. The northern lights outlook for the next nights, with the season answer and where every number came from.
export async function auroraOutlook(input: z.infer<typeof AuroraInput>, deps: Partial<AuroraDeps> = {}) {
  // Tests that bring their own data bring their own second forecast too, or none.
  const d = { ...defaults, ...(deps.load && !deps.met ? { met: async () => null } : {}), ...deps };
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
  // FMI's cloud forecast drives the chance. MET Norway's for the same best hours is read too: when the two differ by
  // 40 points or more, the answer says so instead of sounding sure.
  const first = outlook.nights[0] as (typeof outlook.nights)[number] & { secondForecast?: object };
  const fmiCloud = first?.numbers?.cloudPercent;
  if (first?.bestHours && typeof fmiCloud === "number") {
    const met = await Promise.race([d.met(place.lat, place.lng).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
    const from = Date.parse(first.bestHours.fromIso), to = Date.parse(first.bestHours.toIso);
    const hours = met?.hours.filter((h) => h.ms >= from && h.ms < to) ?? [];
    if (met && hours.length) {
      const metCloud = Math.round(hours.reduce((a, h) => a + h.cloud, 0) / hours.length);
      const disagree = Math.abs(metCloud - fmiCloud) >= 40;
      first.secondForecast = { source: met.source, sourceUrl: met.sourceUrl, licence: met.licence, readAt: met.readAt, cloudPercent: metCloud, disagree };
      if (disagree) {
        outlook.summary = `${outlook.summary} MET Norway expects ${metCloud} % cloud for the same hours (FMI ${fmiCloud} %), so the forecasts disagree: decide at the last moment, or take a tour that drives to clear sky.`;
      }
    }
  }
  return { ...outlook, tours: { placesTonightAndTomorrow: placesNow, ...tours }, darkSpots: spots, season: buildSeason(place, nowMs) };
}
