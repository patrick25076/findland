import { clockOf, type Source } from "@/live/net";

// Road state around Rovaniemi from Fintraffic Digitraffic (CC BY 4.0): the road weather model's rating of the
// road surface and grip, observed now and forecast 2, 4, 6 and 12 hours ahead, for stretches of road we group
// by where a traveller goes. The stretch ids are Digitraffic's and were checked on 4 December 2026.

export const ROADS_SOURCE: Source = {
  key: "roads",
  url: "https://tie.digitraffic.fi/api/weather/v1/forecast-sections/forecasts?xMin=25.2&yMin=66.3&xMax=26.2&yMax=66.8",
  ttl: 300,
  cap: 300,
  ms: 8000,
  headers: { "Accept-Encoding": "gzip" },
};
export const DIGITRAFFIC = { name: "Fintraffic Digitraffic road weather", url: "https://www.digitraffic.fi/en/road-traffic/", licence: "CC BY 4.0" };

export type RouteKey = "airport" | "town" | "south" | "north" | "west" | "east" | "ranua";

export const ROUTES: { key: RouteKey; name: string; ids: string[] }[] = [
  {
    key: "airport",
    name: "Santa Claus Village and the airport (road 4 and Lentokentäntie)",
    ids: ["00004_501_00000_1_0", "00004_502_00000_1_0", "00004_502_00747_0_0", "00004_502_04006_1_0", "00004_503_00000_1_0", "00004_503_00366_0_0", "00951_001_00000_0_0"],
  },
  { key: "town", name: "Town centre (Rovakatu, Kajaanintie)", ids: ["00079_001_00000_1_0", "00078_224_01845_1_0", "00078_224_03001_0_0"] },
  {
    key: "south",
    name: "South to Kemi and Oulu (road 4)",
    ids: ["00004_449_00158_0_0", "00004_449_01711_1_40.505", "00004_448_07658_1_0", "00004_448_02917_0_0", "00004_447_00000_0_0", "00004_446_03881_0_0", "00004_444_06985_0_0"],
  },
  { key: "north", name: "North to Sodankylä and Saariselkä (road 4)", ids: ["00004_504_00025_0_0", "00004_504_06506_0_0", "00004_506_00000_0_0", "00004_507_00000_0_0"] },
  {
    key: "west",
    name: "West to Kittilä and Levi (road 79)",
    ids: ["00079_003_00000_0_0", "00079_003_02923_0_0", "00079_004_00000_0_0", "00079_004_05046_0_0", "00079_005_00000_0_0", "00079_006_00000_0_0", "00079_007_00000_0_0", "00079_008_00000_0_0"],
  },
  {
    key: "east",
    name: "East to Kuusamo and Ruka (road 81)",
    ids: ["00081_001_00748_0_0", "00081_002_00108_0_0", "00081_002_05173_0_0", "00081_004_00014_0_0", "00081_005_00000_0_0", "00081_005_03975_0_0"],
  },
  { key: "ranua", name: "To Ranua (road 78)", ids: ["00078_223_03487_0_0", "00078_222_00000_0_0", "00078_221_00000_0_0"] },
];

const LEVEL: Record<string, number> = { NORMAL_CONDITION: 0, POOR_CONDITION: 1, EXTREMELY_POOR_CONDITION: 2 };
export const LEVEL_WORD = ["normal", "poor", "very poor"] as const;
const SURFACE: Record<string, [number, string]> = { ICE: [4, "icy"], PARTLY_ICY: [3, "partly icy"], SNOW: [2, "snow on the road"], SLUSH: [2, "slush"], FROST: [1, "frost on the road"] };
const FRICTION: Record<string, [number, string]> = { VERY_SLIPPERY: [2, "very slippery"], SLIPPERY: [1, "slippery"] };
const RAIN: Record<string, string> = { LIGHT_RAIN: "light rain", RAIN: "rain", HEAVY_RAIN: "heavy rain", LIGHT_SNOWFALL: "light snow", SNOWFALL: "snow", HEAVY_SNOWFALL: "heavy snow", SLEET: "sleet", HEAVY_SLEET: "heavy sleet" };

type Reason = { precipitationCondition?: string; roadCondition?: string; freezingRainCondition?: boolean; frictionCondition?: string };
type Entry = {
  time?: string;
  type?: string;
  forecastName?: string;
  overallRoadCondition?: string;
  roadTemperature?: number;
  temperature?: number;
  forecastConditionReason?: Reason;
};

export type Horizon = { hours: number; at: string | null; level: number; word: string; why: string[]; stretches: number; poorStretches: number };
export type RouteState = {
  key: RouteKey;
  name: string;
  stretches: number;
  now: { level: number; word: string; poorStretches: number; roadTempC: number | null; airTempC: number | null; at: string | null } | null;
  ahead: Horizon[];
};
export type RoadsRead = { dataUpdatedAt: string | null; routes: RouteState[] };

const HOURS = ["2h", "4h", "6h", "12h"];

function why(r: Reason | undefined): string[] {
  if (!r) return [];
  const out: string[] = [];
  const s = r.roadCondition ? SURFACE[r.roadCondition] : undefined;
  if (s) out.push(s[1]);
  else if (r.roadCondition && !["DRY", "MOIST", "WET"].includes(r.roadCondition)) out.push(r.roadCondition.toLowerCase().replace(/_/g, " "));
  const f = r.frictionCondition ? FRICTION[r.frictionCondition] : undefined;
  if (f) out.push(f[1]);
  if (r.freezingRainCondition) out.push("freezing rain");
  const p = r.precipitationCondition ? RAIN[r.precipitationCondition] : undefined;
  if (p) out.push(p);
  return out;
}

const rank = (r: Reason | undefined) => (r?.roadCondition ? (SURFACE[r.roadCondition]?.[0] ?? 0) : 0) * 10 + (r?.frictionCondition ? (FRICTION[r.frictionCondition]?.[0] ?? 0) : 0);
const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const mean = (xs: (number | null)[]) => {
  const n = xs.filter((x): x is number => x !== null);
  return n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10 : null;
};

export function parseRoads(text: string): RoadsRead {
  const json = JSON.parse(text) as { dataUpdatedTime?: string; forecastSections?: { id?: string; forecasts?: Entry[] }[] };
  const byId = new Map((json.forecastSections ?? []).map((s) => [s.id, s.forecasts ?? []]));
  const routes: RouteState[] = [];
  for (const route of ROUTES) {
    const found = route.ids.map((id) => byId.get(id)).filter((f): f is Entry[] => Array.isArray(f) && f.length > 0);
    if (found.length === 0) continue;
    const at = (name: string) => found.map((f) => f.find((e) => e.forecastName === name)).filter((e): e is Entry => !!e);
    const obs = at("0h");
    const nowLevels = obs.map((e) => LEVEL[e.overallRoadCondition ?? ""] ?? 0);
    const worstNow = nowLevels.length ? Math.max(...nowLevels) : null;
    const ahead: Horizon[] = HOURS.flatMap((name) => {
      const es = at(name);
      if (es.length === 0) return [];
      const levels = es.map((e) => LEVEL[e.overallRoadCondition ?? ""] ?? 0);
      const level = Math.max(...levels);
      const worst = es.filter((e) => (LEVEL[e.overallRoadCondition ?? ""] ?? 0) === level).sort((a, b) => rank(b.forecastConditionReason) - rank(a.forecastConditionReason))[0];
      return [
        {
          hours: Number.parseInt(name, 10),
          at: worst.time ? clockOf(worst.time) : null,
          level,
          word: LEVEL_WORD[level],
          why: level > 0 ? why(worst.forecastConditionReason) : [],
          stretches: es.length,
          poorStretches: levels.filter((l) => l > 0).length,
        },
      ];
    });
    routes.push({
      key: route.key,
      name: route.name,
      stretches: found.length,
      now:
        worstNow === null
          ? null
          : {
              level: worstNow,
              word: LEVEL_WORD[worstNow],
              poorStretches: nowLevels.filter((l) => l > 0).length,
              roadTempC: mean(obs.map((e) => numOrNull(e.roadTemperature))),
              airTempC: mean(obs.map((e) => numOrNull(e.temperature))),
              at: obs[0]?.time ? clockOf(obs[0].time) : null,
            },
      ahead,
    });
  }
  return { dataUpdatedAt: json.dataUpdatedTime ?? null, routes };
}

/** One plain line for a route: now, then the worst hour in the next 12. */
export function roadLine(r: RouteState): string {
  const parts: string[] = [];
  if (r.now) {
    const temp = r.now.roadTempC !== null ? ` Road surface ${r.now.roadTempC} °C.` : "";
    const some = r.now.level > 0 && r.now.poorStretches < r.stretches ? ` (${r.now.poorStretches} of ${r.stretches} stretches)` : "";
    parts.push(`${r.name}: ${r.now.word}${some} at ${r.now.at ?? "the last reading"}.${temp}`);
  } else parts.push(`${r.name}: no reading now.`);
  const base = r.now?.level ?? 0;
  const worst = r.ahead.reduce<Horizon | null>((w, h) => (!w || h.level > w.level ? h : w), null);
  if (!worst) parts.push("No forecast read.");
  else if (worst.level > base || (worst.level > 0 && worst.level === base)) {
    const first = r.ahead.find((h) => h.level === worst.level) ?? worst;
    const reason = first.why.length ? `: ${first.why.join(", ")}` : "";
    parts.push(base === worst.level ? `Forecast: still ${worst.word} through the next ${Math.max(...r.ahead.map((h) => h.hours))} hours${reason}.` : `Forecast: ${worst.word} from ${first.at ?? `in ${first.hours} hours`}${reason}.`);
  } else parts.push(`Forecast: ${LEVEL_WORD[worst.level]} for the next ${Math.max(...r.ahead.map((h) => h.hours))} hours.`);
  return parts.join(" ");
}
