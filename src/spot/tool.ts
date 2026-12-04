import { z } from "zod";
import { feelsLike, wearLine } from "@/atlas/conditions";
import { PLACES } from "@/aurora/facts";
import { loadAurora } from "@/aurora/load";
import { buildOutlook } from "@/aurora/outlook";
import type { AuroraData } from "@/aurora/sources";
import { auroraTours } from "@/aurora/town";
import { blend, spotForecasts, windowCloud, type SpotForecasts } from "./cloud";
import { spotData, type Place, type SpotData } from "./data";
import { bearing, compass, fiDate, hhmm, km, round1km, type Pt } from "./geo";
import { resolveWhere, areaWords, type LocationHint, type Where } from "./where";

// aurora_spot: where to stand tonight to see the northern lights, ranked for this person.
// Read only. The person's place is used for this one call: it is never stored and never logged (the tool log keeps no place at all).

const HintSchema = z
  .object({
    latitude: z.union([z.number(), z.string()]).optional(),
    longitude: z.union([z.number(), z.string()]).optional(),
    city: z.string().max(60).optional(),
    region: z.string().max(60).optional(),
    country: z.string().max(60).optional(),
  })
  .describe("Only the coarse location hint the app gave (ChatGPT: openai/userLocation). Pass nothing else about the user.");

export const SpotInput = z.object({
  near: z.string().max(120).optional().describe("Where the person is: a hotel, 'Santa Claus Village', 'the railway station', 'the airport', 'Ounasvaara', 'city centre'. Best when the user said it"),
  lat: z.number().min(60).max(70).optional().describe("Latitude, only when the user or the phone gave exact numbers"),
  lng: z.number().min(18).max(32).optional().describe("Longitude, with lat"),
  hasCar: z.boolean().optional().describe("true if they have a car, false if not. Ask if you do not know: it changes the answer"),
  onFoot: z.number().int().min(0).max(180).optional().describe("Minutes they are willing to walk, one way. Default 40"),
  when: z.string().max(20).optional().describe("'now' (default, same as tonight) or a night as YYYY-MM-DD. After the third night only a rough outlook exists"),
  locationHint: HintSchema.optional(),
});
/** The coarse hint ChatGPT sends with a tool call (_meta["openai/userLocation"]). Nothing else of the meta is read. */
export function hintFromMeta(meta: Record<string, unknown> | undefined): LocationHint | undefined {
  const raw = meta?.["openai/userLocation"];
  const p = HintSchema.safeParse(raw);
  return p.success ? p.data : undefined;
}
export type SpotArgs = z.infer<typeof SpotInput>;

// How the straight line becomes a journey. Stated in the answer. No routing service is used: none of the open ones allows a public tool.
export const WALK_FACTOR = 1.25;
export const CAR_FACTOR = 1.35;
const WALK_KMH = 4;
const CAR_KMH = 50;

const STAY_OPEN_PATH =
  "Stay off roads: never stand on a road or its verge, a driver cannot see you on a dark road. Park in a car park or a lay-by and walk from there. " +
  "Cold drains a phone battery fast: charge it, keep it inside your jacket, and take a head torch with a red light. Tell someone where you go.";

const brightness = (p: Place) => 0.25 * Math.max(0, p.lightHere - 6) + 0.45 * Math.max(0, p.lightAround3km - 6) + 0.3 * Math.max(0, p.lightNorth - 6);
const darkScore = (b: number) => Math.round(100 * (1 - Math.min(1, Math.log2(1 + b / 3) / 6.3)));
const darkWords = (b: number) => (b < 2 ? "very dark" : b < 6 ? "dark" : b < 20 ? "some glow from the town" : b < 60 ? "bright glow from the town" : "city lights");
const viewOf = (p: Place) =>
  !p.view
    ? { score: 0.5, words: "view to the north not checked" }
    : p.view.meanDeg <= 1.5
      ? { score: 1, words: `open to the north: the ground rises ${p.view.meanDeg}° at most, so the low aurora is not hidden by hills` }
      : p.view.meanDeg <= 3.5
        ? { score: 0.7, words: `mostly open to the north: hills rise ${p.view.meanDeg}° on average, ${p.view.maxDeg}° at most` }
        : { score: 0.3, words: `partly blocked to the north: hills rise ${p.view.meanDeg}° on average, ${p.view.maxDeg}° at most` };

/** A Finnish clock time on a date as a moment. */
function fiMs(date: string, clock: string, plusDays = 0): number {
  const [h, m] = clock.split(":").map(Number);
  const base = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + plusDays, h, m);
  for (const off of [2, 3]) if (hhmm(base - off * 3_600_000) === clock) return base - off * 3_600_000;
  return base - 2 * 3_600_000;
}

type Travel = {
  km: number;
  walk: { minutes: number; km: number } | null;
  car: { minutes: number; km: number };
  taxi: { minutes: number; km: number; note: string };
  bus: string;
  method: string;
};

function travelTo(from: Pt, to: Pt): Travel {
  const d = km(from, to);
  const walkKm = d * WALK_FACTOR;
  const carKm = d * CAR_FACTOR;
  return {
    km: +d.toFixed(1),
    walk: { minutes: Math.round((walkKm / WALK_KMH) * 60), km: +walkKm.toFixed(1) },
    car: { minutes: Math.round((carKm / CAR_KMH) * 60) + 3, km: +carKm.toFixed(1) },
    taxi: { minutes: Math.round((carKm / CAR_KMH) * 60) + 3, km: +carKm.toFixed(1), note: "drive time only: a taxi takes 5 to 15 minutes to arrive, ask for a price before you go, and agree on the way back" },
    bus: "not checked: no bus data for these places. Many of them have no bus at night",
    method: `Straight line ${d.toFixed(1)} km. Walking: line x ${WALK_FACTOR} at ${WALK_KMH} km/h. Car or taxi: line x ${CAR_FACTOR} at ${CAR_KMH} km/h plus 3 minutes. An estimate, not a route: no routing service was used`,
  };
}

const directions = (p: Pt, mode: "driving" | "walking") => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=${mode}`;

export type SpotDeps = {
  now: () => number;
  load: (place: (typeof PLACES)[number]) => Promise<AuroraData>;
  weather: (lat: number, lng: number) => Promise<SpotForecasts>;
  tours: typeof auroraTours;
  data: () => Promise<SpotData>;
};
const defaults: SpotDeps = { now: () => Date.now(), load: loadAurora, weather: spotForecasts, tours: auroraTours, data: spotData };

const within = <T,>(work: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([work.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms).unref?.())]);

/** Farther than this in a straight line, a dark spot is not a plan for tonight. */
const MAX_SPOT_KM = 120;

export async function auroraSpot(input: SpotArgs, hint?: LocationHint, deps: Partial<SpotDeps> = {}) {
  const d = { ...defaults, ...deps };
  const nowMs = d.now();
  const data = await d.data();
  // Camp sites in the data are private resorts: not a place to send strangers to stand.
  const pool = data.places.filter((p) => p.kind !== "camp site");
  const where = resolveWhere(input, hint, data);
  const you: Pt = { lat: where.lat, lng: where.lng };
  const youOut = where.kind === "named" ? { lat: where.lat, lng: where.lng } : round1km(you);

  // 1. Tonight: activity, the clock, the dark hours (aurora_outlook's own readers, no tours read here)
  const town = PLACES[0];
  const auroraData = await within(d.load(town), 9000);
  const missing: { source: string; effect: string }[] = [];
  const outlook = auroraData ? buildOutlook(town, auroraData, nowMs, 7) : null;
  if (!outlook) missing.push({ source: "NOAA and FMI aurora feeds", effect: "the chance of aurora is not known right now" });
  else for (const m of outlook.missing) missing.push(m);
  const wantDate = input.when && /^\d{4}-\d{2}-\d{2}$/.test(input.when) ? input.when : null;
  const night = outlook ? (wantDate ? outlook.nights.find((n) => n.night === wantDate) : outlook.nights[0]) : undefined;
  const nightDate = night?.night ?? wantDate ?? fiDate(nowMs - (Number(hhmm(nowMs).slice(0, 2)) < 6 ? 86_400_000 : 0));
  const clockFrom = night?.darkness.darkFrom ?? "17:00";
  const clockTo = night?.darkness.darkTo ?? "08:00";
  const darkFrom = fiMs(nightDate, clockFrom);
  const darkTo = fiMs(nightDate, clockTo, clockTo <= clockFrom ? 1 : 0);
  const fromMs = Math.max(nowMs, darkFrom);
  const toMs = darkTo;
  const best = night?.bestHours;
  const bestFrom = best ? Date.parse(best.fromIso) : null;
  const bestTo = best ? Date.parse(best.toIso) : null;
  const darkNow = nowMs >= darkFrom && nowMs <= darkTo;
  const chance = night?.chance ?? "unknown";

  // 2. Candidate places, first pass without cloud
  const hasCar = input.hasCar;
  const walkMax = input.onFoot ?? 40;
  const first = pool
    .map((p) => {
      const t = travelTo(you, p);
      const b = brightness(p);
      const walkable = (t.walk?.minutes ?? 999) <= walkMax;
      const minutes = hasCar === false ? (walkable ? t.walk!.minutes : t.taxi.minutes + 10) : hasCar === true ? t.car.minutes : walkable ? t.walk!.minutes : t.car.minutes + 5;
      const close = Math.max(0, 1 - minutes / 90);
      return { p, t, b, walkable, minutes, close, pre: 0.5 * (darkScore(b) / 100) + 0.15 * viewOf(p).score + 0.35 * close };
    })
    .sort((a, b) => b.pre - a.pre);
  // The dark spots cover the Rovaniemi area. A spot more than MAX_SPOT_KM away is never a plan for tonight.
  const reachable = first.filter((c) => c.t.km <= MAX_SPOT_KM);
  const nearestFar = reachable.length === 0 ? [...first].sort((a, b) => a.t.km - b.t.km)[0] : undefined;
  const spread: typeof first = [];
  for (const c of reachable) if (spread.length < 8 && !spread.some((s) => km(s.p, c.p) < 2.5)) spread.push(c);

  // 3. Cloud at each candidate's own coordinates, all at once, no longer than 7 seconds
  const weathers = await Promise.all(spread.map((c) => within(d.weather(c.p.lat, c.p.lng), 7000)));
  const scored = spread.map((c, i) => {
    const f = weathers[i] ?? { met: null, fmi: null };
    const w = blend(f);
    const win = w ? windowCloud(w, fromMs, toMs, 2) : null;
    // Each forecast on its own over the clearest run, to see if they agree
    const run = win?.clearest;
    const own = (x: typeof f.met) => (x && run ? (windowCloud(x, run.from, run.to, 1)?.meanPercent ?? null) : null);
    const byForecast = { metNorway: own(f.met), fmi: own(f.fmi) };
    const disagree = byForecast.metNorway !== null && byForecast.fmi !== null && Math.abs(byForecast.metNorway - byForecast.fmi) >= 40;
    const clear = win ? 1 - win.clearest.mean / 100 : 0.5;
    const score = 0.32 * (darkScore(c.b) / 100) + 0.36 * clear + 0.1 * viewOf(c.p).score + 0.22 * c.close;
    return { ...c, w, f, win, clear, score, byForecast, disagree };
  });
  scored.sort((a, b) => b.score - a.score);
  const top: typeof scored = [];
  for (const c of scored) if (top.length < 3 && !top.some((s) => km(s.p, c.p) < 3)) top.push(c);

  // 4. The answer for each of the three
  const places = top.map((c, i) => {
    const win = c.win;
    const run = win?.clearest;
    // Inside the clearest run, prefer the hours the aurora is expected: this only moves the start, the cloud number is the run's own.
    const feels = win && win.tempC !== null ? feelsLike(win.tempC, win.windMs) : null;
    const lake = /shore/.test(c.p.kind);
    return {
      rank: i + 1,
      name: c.p.name,
      kind: c.p.kind,
      lat: c.p.lat,
      lng: c.p.lng,
      distanceKm: c.t.km,
      directionFromYou: compass(bearing(you, c.p)),
      travel: {
        walk: c.t.walk && c.t.walk.minutes <= 90 ? c.t.walk : null,
        car: c.t.car,
        taxi: c.t.taxi,
        bus: c.t.bus,
        needsRide: !c.walkable,
        method: c.t.method,
      },
      why: [
        `Darkness: ${darkWords(c.b)} (score ${darkScore(c.b)} of 100, from NASA night lights).`,
        win && run
          ? `Cloud at this spot: ${run.mean}% in the clearest two hours (${hhmm(run.from)} to ${hhmm(run.to + 3_600_000)}), ${win.meanPercent}% on average over the dark hours, range ${win.minPercent} to ${win.maxPercent}%.`
          : "Cloud at this spot: not read, the forecast did not answer for it.",
        `View: ${viewOf(c.p).words}. Terrain only: trees and buildings are not in the data.`,
        `${c.t.km} km from you, ${compass(bearing(you, c.p))}: ${c.walkable ? `${c.t.walk!.minutes} min on foot, ` : ""}${c.t.car.minutes} min by car or taxi.`,
        c.p.kmFromCentre > 8 && !/village|centre/.test(c.p.kind) ? "Whether a road reaches it, and whether it is ploughed, is not in the data: check the last stretch before you leave." : "",
      ].filter(Boolean),
      bestWindow: run ? { from: hhmm(run.from), to: hhmm(run.to + 3_600_000), fromIso: new Date(run.from).toISOString(), toIso: new Date(run.to + 3_600_000).toISOString(), cloudPercent: run.mean } : null,
      darkness: { score: darkScore(c.b), words: darkWords(c.b), nightLightIndex: { here: c.p.lightHere, within3km: c.p.lightAround3km, toTheNorth: c.p.lightNorth }, scale: "NASA night light picture, 0 dark to 255 bright; only the order counts" },
      cloud:
        c.w && win
          ? {
              ...win,
              byForecast: c.byForecast,
              forecastsDisagree: c.disagree,
              sources: [c.f.met, c.f.fmi].flatMap((x) => (x ? [{ source: x.source, sourceUrl: x.sourceUrl, licence: x.licence, readAt: x.readAt, coversTo: x.coversTo }] : [])),
              how: c.f.met && c.f.fmi ? "Mean of MET Norway and the Finnish Meteorological Institute for each hour." : `Only ${c.f.met ? "MET Norway" : "the Finnish Meteorological Institute"} answered for this spot.`,
            }
          : null,
      view: c.p.view ? { elevationM: c.p.view.elevationM, northHorizonDegrees: c.p.view.meanDeg, highestNorthHillDegrees: c.p.view.maxDeg, words: viewOf(c.p).words, note: "ground height only, trees not checked" } : { words: "view not checked" },
      wear: feels !== null && win ? `${Math.round(win.tempC!)} °C, feels like ${feels} °C at this spot. ${wearLine(feels, win.windMs ?? 0)}` : "Temperature at this spot was not read, so no clothing line: dress for the coldest night you can imagine and bring spare layers.",
      safety: `${STAY_OPEN_PATH}${lake ? " This is a shore: stay on land. We have no source that says the ice here is safe, so do not step on it." : ""}${feels !== null && feels <= -25 ? " It is very cold: keep moving, do not stay out longer than an hour without a warm-up." : ""}`,
      directionsUrl: directions(c.p, c.walkable && hasCar !== true ? "walking" : "driving"),
      geoUri: `geo:${c.p.lat},${c.p.lng}?q=${c.p.lat},${c.p.lng}(${encodeURIComponent(c.p.name)})`,
      placeSource: { source: c.p.source, sourceUrl: c.p.sourceUrl, readAt: c.p.readAt },
    };
  });

  // 5. The headline
  const lead = top[0];
  const tonightWord = wantDate ? `on ${wantDate}` : "tonight";
  const sky = lead?.win?.clearest.mean;
  const allClosed = top.length > 0 && top.every((c) => (c.win?.clearest.mean ?? 0) >= 85 && c.w && !c.disagree);
  const noCloudRead = top.length > 0 && top.every((c) => !c.win);
  const quiet = chance === "none" || chance === "very low" || chance === "low";
  let verdict: "go now" | "go later" | "stay in" | "uncertain";
  let headline: string;
  const leave = (c: (typeof top)[number]) => {
    const start = c.win ? c.win.clearest.from : fromMs;
    const travelMs = (hasCar === false && !c.walkable ? c.t.taxi.minutes + 10 : c.walkable && hasCar !== true ? c.t.walk!.minutes : c.t.car.minutes) * 60_000;
    return Math.floor(Math.max(nowMs, start - travelMs) / 300_000) * 300_000;
  };
  if (!lead && nearestFar) {
    verdict = "uncertain";
    headline = `FindLand's dark sky spots cover the Rovaniemi area for now. The nearest, ${nearestFar.p.name}, is ${nearestFar.t.km} km from ${where.label}: too far for tonight. Where you are, walk 10 to 15 minutes away from street lights and look north.${chance === "unknown" ? "" : ` Aurora activity ${tonightWord} is ${chance}.`}`;
  } else if (!lead) {
    verdict = "uncertain";
    headline = "No place could be ranked: the place data did not load.";
  } else if (lead.disagree && !allClosed) {
    verdict = "uncertain";
    headline =
      `The two forecasts disagree about the sky ${tonightWord}: at ${lead.p.name} the Finnish Meteorological Institute expects ${lead.byForecast.fmi}% cloud in the clearest hours (${hhmm(lead.win!.clearest.from)} to ${hhmm(lead.win!.clearest.to + 3_600_000)}), MET Norway expects ${lead.byForecast.metNorway}%. ` +
      `Aurora activity is ${chance}. If you go, decide at the last moment: look up when you step outside, and go to ${lead.p.name} only if the sky is breaking up. Otherwise stay in or take a tour.`;
  } else if (allClosed) {
    verdict = "stay in";
    headline = `Stay in ${tonightWord}: the sky is closed at all three best spots (${top.map((c) => `${c.win!.clearest.mean}%`).join(", ")} cloud in the clearest two hours). A tour that drives to clear sky is the better bet.`;
  } else if (noCloudRead) {
    verdict = "uncertain";
    headline = `The cloud forecast did not answer for any spot, so I cannot say if the sky is open. ${chance === "unknown" ? "The aurora feeds were down too." : `Activity ${tonightWord} is ${chance}.`} Try again in a few minutes, or look at the sky from ${lead.p.name}.`;
  } else if (quiet && (sky ?? 100) < 70) {
    verdict = "stay in";
    headline = `Activity ${tonightWord} is ${chance} (${night?.chanceLine ?? ""}). The sky at ${lead.p.name} is open (${sky}% cloud), so it is worth a short try only if you are already out. A tour is a better use of a cold evening.`;
  } else if (lead.win && darkNow && lead.win.clearest.from - nowMs < 45 * 60_000) {
    verdict = "go now";
    headline = `Go now to ${lead.p.name}: ${lead.t.km} km, about ${hasCar === false && !lead.walkable ? lead.t.taxi.minutes + 10 : lead.walkable && hasCar !== true ? lead.t.walk!.minutes : lead.t.car.minutes} min. Clear from ${hhmm(lead.win.clearest.from)} (${sky}% cloud), activity ${chance === "unknown" ? "not known" : chance}.`;
  } else {
    verdict = "go later";
    const at = hhmm(leave(lead));
    headline = `Go at ${at}: leave for ${lead.p.name} then. The sky there is clearest ${hhmm(lead.win?.clearest.from ?? fromMs)} to ${hhmm((lead.win?.clearest.to ?? fromMs) + 3_600_000)} (${sky ?? "unknown"}% cloud), activity ${chance === "unknown" ? "not known" : chance}${best ? `, best aurora hours ${best.from} to ${best.to}` : ""}.`;
  }

  // 6. How sure
  const cloudRead = top.filter((c) => c.win).length;
  const hoursAhead = (lead?.win ? lead.win.clearest.from - nowMs : 0) / 3_600_000;
  const howSure = {
    level: cloudRead === 0 || !night ? "low" : night.rough || hoursAhead > 30 ? "low" : hoursAhead > 12 ? "medium" : "fairly sure",
    why:
      `Cloud is read at each spot's own coordinates (${cloudRead} of ${top.length}), but the forecast grid is a few km wide and changes through the night. ` +
      `Aurora comes in bursts of 10 to 20 minutes; the chance is a forecast of how active the sky is, not a promise that you will see it.` +
      (night?.rough ? " Past the third night only a rough outlook exists." : ""),
  };

  // 7. When the answer should say go to a tour
  const toursWanted = verdict === "stay in" || quiet;
  const tours = toursWanted ? await within(d.tours(town), 3000) : null;

  const brightestNote = first.slice(0, 1)[0]?.walkable ? undefined : "Nothing dark is within walking distance: the dark places are all a ride away.";
  return {
    headline,
    verdict,
    asOf: new Date(nowMs).toISOString(),
    night: nightDate,
    locationUsed: {
      kind: where.kind,
      label: where.label,
      howExact: where.exactness,
      withinKm: where.uncertaintyKm,
      privacy: "Used for this one answer only. Not stored, not logged. The position in this answer is rounded to about 1 km unless it is a named place.",
      note: where.note,
      source: where.source,
      sourceUrl: where.sourceUrl,
    },
    askUser: where.askUser,
    askAbout: hasCar === undefined ? "Ask the user if they have a car: with a car the dark places further out open up, without one a taxi is the way." : undefined,
    tonight: night
      ? {
          chance,
          chanceLine: night.chanceLine,
          kp: night.numbers?.kp,
          bestAuroraHours: best ? { from: best.from, to: best.to } : null,
          darkFrom: clockFrom,
          darkTo: clockTo,
          moon: night.darkness.moon?.line,
          activityNow: outlook?.now.line,
          source: night.kpSource,
        }
      : null,
    places,
    howSure,
    nothingNear: brightestNote,
    map: {
      you: { ...youOut, label: where.label, howExact: where.uncertaintyKm },
      places: places.map((p) => ({ rank: p.rank, name: p.name, lat: p.lat, lng: p.lng, cloudPercent: p.bestWindow?.cloudPercent ?? null, darknessScore: p.darkness.score })),
      lineToBest: places[0] ? { from: youOut, to: { lat: places[0].lat, lng: places[0].lng }, minutes: top[0].walkable && hasCar !== true ? places[0].travel.walk?.minutes : places[0].travel.car.minutes, mode: top[0].walkable && hasCar !== true ? "walk" : "car", straightKm: places[0].distanceKm } : null,
      lightPollution: { ...gridOf(data), note: "Shading for the map: each digit is a 2 km cell, 0 dark to 9 bright, north row first. NASA night lights." },
      picture: places.length ? mapPictureUrl(youOut, places) : null,
    },
    tours: tours && "tours" in tours ? { why: "Tours drive to where the sky is clear. From aurora_outlook; call it for places left tonight.", items: tours.tours.slice(0, 3) } : undefined,
    missing,
    sources: [
      { about: "darkness", ...data.sources.darkness, readAt: data.builtAt },
      { about: "view to the north", ...data.sources.terrain, readAt: data.builtAt },
      { about: "places", sources: data.sources.places, readAt: data.builtAt },
      { about: "cloud, temperature and wind at each spot", source: "MET Norway, Locationforecast (cloud, temperature, wind) and the Finnish Meteorological Institute open data (cloud)", sourceUrl: "https://api.met.no/weatherapi/locationforecast/2.0/documentation", licence: "MET Norway CC BY 4.0 and NLOD 2.0; FMI CC BY 4.0" },
      { about: "aurora activity", source: "NOAA SWPC and the Finnish Meteorological Institute, through aurora_outlook", sourceUrl: "https://findland.app/aurora", licence: "NOAA public data, FMI CC BY 4.0" },
    ],
    notChecked: [
      "Trees: the view uses ground height only, so a forest can hide the north.",
      "Roads and parking at the spots: not in the data, so no road distance, only a straight line with a stated factor.",
      "Ice on lakes: no source says any ice is safe, so no lake is recommended to walk on.",
      "Bus times.",
    ],
    note: "A forecast, not a promise. Times are Finnish time. Show each source link next to its fact.",
  };
}

function gridOf(data: SpotData) {
  const g = data.grid;
  return { cellKm: g.cellKm, cells: g.cells, centre: data.centre, halfWidthKm: g.halfWidthKm, rowOrder: g.rowOrder, rows: g.rows, scale: g.scale };
}

/** A map picture made by our own endpoint from the night light grid, with no map tile server. Only rounded positions go in the address. */
function mapPictureUrl(you: Pt, places: { lat: number; lng: number }[]) {
  const q = new URLSearchParams({ o: `${you.lat.toFixed(2)},${you.lng.toFixed(2)}`, p: places.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";") });
  return `https://findland.app/api/spot-map?${q.toString()}`;
}

export { areaWords };
export type { Where };
