import { clockOf, type Source } from "@/live/net";

// Weather measured on the ground now, not a forecast.
// 1. FMI open data (CC BY 4.0): the stations in and around Rovaniemi. Each parameter is the latest value that station sent.
// 2. The airport's METAR (EFRO) from the US Aviation Weather Center (US government data, public domain).

export const FMI_SOURCE: Source = {
  key: "fmi-obs",
  url: "https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::observations::weather::multipointcoverage&bbox=25.0,66.2,26.4,66.9&parameters=t2m,ws_10min,wg_10min,snow_aws,vis,n_man&timestep=10",
  ttl: 300,
  cap: 300,
  ms: 8000,
};
export const FMI = { name: "Finnish Meteorological Institute open data, observations", url: "https://en.ilmatieteenlaitos.fi/open-data", licence: "CC BY 4.0" };
export const METAR_SOURCE: Source = {
  key: "metar",
  url: "https://aviationweather.gov/api/data/metar?ids=EFRO&format=json&hours=3",
  ttl: 300,
  cap: 300,
  ms: 6000,
};
export const AWC = { name: "NOAA Aviation Weather Center, METAR for Rovaniemi airport (EFRO)", url: "https://aviationweather.gov/", licence: "US government data, public domain" };

const PARAMS = ["t2m", "ws_10min", "wg_10min", "snow_aws", "vis", "n_man"] as const;
type Param = (typeof PARAMS)[number];
export type Reading = { value: number; at: string | null };
export type Station = { name: string; tempC?: Reading; windMs?: Reading; gustMs?: Reading; snowCm?: Reading; visibilityM?: Reading; cloudOktas?: Reading };
export type FmiRead = { stations: Station[] };

const FIELD: Record<Param, keyof Omit<Station, "name">> = {
  t2m: "tempC",
  ws_10min: "windMs",
  wg_10min: "gustMs",
  snow_aws: "snowCm",
  vis: "visibilityM",
  n_man: "cloudOktas",
};

export function parseFmi(xml: string): FmiRead {
  const names = [...new Set([...xml.matchAll(/<gml:name codeSpace="http:\/\/xml\.fmi\.fi\/namespace\/locationcode\/name">([^<]*)<\/gml:name>/g)].map((m) => m[1].trim()))];
  const fields = [...xml.matchAll(/<swe:field name="(\w+)"/g)].map((m) => m[1]);
  const positions = (/<gmlcov:positions>([\s\S]*?)<\/gmlcov:positions>/.exec(xml)?.[1] ?? "").trim().split("\n").map((l) => l.trim().split(/\s+/));
  const values = (/<gml:doubleOrNilReasonTupleList>([\s\S]*?)<\/gml:doubleOrNilReasonTupleList>/.exec(xml)?.[1] ?? "").trim().split("\n").map((l) => l.trim().split(/\s+/));
  if (fields.length === 0 || positions.length !== values.length) throw new Error("unexpected FMI answer");
  const places: string[] = [];
  const stations = new Map<string, Station>();
  positions.forEach((p, i) => {
    const place = `${p[0]} ${p[1]}`;
    let idx = places.indexOf(place);
    if (idx < 0) idx = places.push(place) - 1;
    const st = stations.get(place) ?? { name: names[idx] ?? `station ${idx + 1}` };
    stations.set(place, st);
    fields.forEach((f, j) => {
      const v = Number(values[i][j]);
      const field = FIELD[f as Param];
      if (field && Number.isFinite(v)) st[field] = { value: v, at: clockOf(Number(p[2]) * 1000) };
    });
  });
  return { stations: [...stations.values()].filter((s) => Object.keys(s).length > 1) };
}

export function fmiLine(s: Station): string {
  const bits: string[] = [];
  if (s.tempC) bits.push(`${s.tempC.value} °C`);
  if (s.windMs) bits.push(`wind ${s.windMs.value} m/s${s.gustMs ? `, gusts ${s.gustMs.value}` : ""}`);
  if (s.snowCm) bits.push(`snow ${s.snowCm.value} cm on the ground`);
  if (s.visibilityM) bits.push(`visibility ${s.visibilityM.value >= 1000 ? `${Math.round(s.visibilityM.value / 100) / 10} km` : `${Math.round(s.visibilityM.value)} m`}`);
  if (s.cloudOktas) bits.push(s.cloudOktas.value >= 9 ? "sky not visible" : `cloud ${s.cloudOktas.value} of 8`);
  const at = s.tempC?.at ?? s.windMs?.at ?? s.snowCm?.at ?? s.cloudOktas?.at;
  return `${s.name}: ${bits.join(", ")}${at ? ` (${at})` : ""}.`;
}

type MetarRow = {
  obsTime?: number;
  temp?: number;
  wdir?: number | string;
  wspd?: number;
  wgst?: number | null;
  visib?: number | string;
  cover?: string;
  clouds?: { cover?: string; base?: number }[];
  fltCat?: string;
  rawOb?: string;
};
export type MetarRead = {
  at: string | null;
  tempC: number | null;
  windDirection: number | "variable" | null;
  windMs: number | null;
  gustMs: number | null;
  visibilityKm: number | null;
  visibilityAtLeast: boolean;
  cloud: string;
  flightCategory: string | null;
  raw: string;
};

const KT = 0.514444;
const round1 = (n: number) => Math.round(n * 10) / 10;
const CLOUD: Record<string, string> = { CAVOK: "no cloud below 5,000 ft and good visibility", SKC: "clear sky", CLR: "clear sky", NSC: "no significant cloud", FEW: "a few clouds", SCT: "scattered cloud", BKN: "broken cloud", OVC: "overcast", VV: "sky not visible" };

export function parseMetar(text: string): MetarRead {
  const rows = JSON.parse(text) as MetarRow[];
  const m = Array.isArray(rows) ? [...rows].sort((a, b) => (b.obsTime ?? 0) - (a.obsTime ?? 0))[0] : undefined;
  if (!m) throw new Error("no METAR");
  const vis = typeof m.visib === "string" ? Number.parseFloat(m.visib) : m.visib;
  const layers = (m.clouds ?? []).filter((c) => c.cover).map((c) => `${CLOUD[c.cover ?? ""] ?? c.cover}${c.base ? ` at ${Math.round(c.base * 0.3048 / 10) * 10} m` : ""}`);
  return {
    at: m.obsTime ? clockOf(m.obsTime * 1000) : null,
    tempC: typeof m.temp === "number" ? m.temp : null,
    windDirection: typeof m.wdir === "number" ? m.wdir : m.wdir === "VRB" ? "variable" : null,
    windMs: typeof m.wspd === "number" ? round1(m.wspd * KT) : null,
    gustMs: typeof m.wgst === "number" ? round1(m.wgst * KT) : null,
    visibilityKm: typeof vis === "number" && Number.isFinite(vis) ? round1(vis * 1.609) : null,
    visibilityAtLeast: typeof m.visib === "string" && m.visib.endsWith("+"),
    cloud: layers.length ? layers.join(", ") : CLOUD[m.cover ?? ""] ?? "cloud not stated",
    flightCategory: m.fltCat ?? null,
    raw: m.rawOb ?? "",
  };
}

const FLIGHT: Record<string, string> = {
  VFR: "good for flying (VFR)",
  MVFR: "marginal for flying (low cloud or reduced visibility)",
  IFR: "poor for flying (IFR: low cloud or low visibility), delays are likely",
  LIFR: "very poor for flying (LIFR), delays or cancellations are likely",
};

export function metarLine(m: MetarRead): string {
  const bits: string[] = [];
  if (m.tempC !== null) bits.push(`${m.tempC} °C`);
  if (m.windMs !== null) bits.push(`wind ${m.windDirection === "variable" ? "variable" : m.windDirection !== null ? `from ${m.windDirection}°` : ""} ${m.windMs} m/s${m.gustMs ? `, gusts ${m.gustMs}` : ""}`.replace(/\s+/g, " "));
  if (m.visibilityKm !== null) bits.push(`visibility ${m.visibilityAtLeast ? "10 km or more" : `${m.visibilityKm} km`}`);
  bits.push(m.cloud);
  const cat = m.flightCategory ? ` Flying conditions: ${FLIGHT[m.flightCategory] ?? m.flightCategory}.` : "";
  return `Rovaniemi airport at ${m.at ?? "the last report"}: ${bits.join(", ")}.${cat}`;
}
