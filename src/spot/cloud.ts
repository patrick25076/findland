import { z } from "zod";
import { cached, getText } from "@/atlas/net";
import { URLS, parseFmiCloud } from "@/aurora/sources";
import { sharedStore } from "@/store/shared";

// Cloud, temperature and wind at one spot, hour by hour, from MET Norway Locationforecast at the spot's own coordinates.
// MET Norway's terms (https://api.met.no/doc/TermsOfService): an identifying User-Agent (set in src/atlas/net.ts), at most 4 decimals in
// the coordinates (we send 2), no reading more often than the data changes (kept 1 hour), credit to MET Norway, licence CC BY 4.0 and NLOD 2.0.
// Two spots in the same 0.02 degree square (about 1 km by 2 km) share one read. A daily cap keeps the number of reads low.
// If MET does not answer for a spot, the Finnish Meteorological Institute's cloud forecast (CC BY 4.0) is tried, cloud only.

export const MET_SOURCE = { source: "MET Norway, Locationforecast", licence: "CC BY 4.0 and NLOD 2.0", licenceUrl: "https://api.met.no/doc/License" };
export const FMI_SOURCE = { source: "Finnish Meteorological Institute open data, edited forecast", licence: "CC BY 4.0", licenceUrl: "https://en.ilmatieteenlaitos.fi/open-data-licence" };

export const DAILY_CAP = 500;
export type Hour = { ms: number; cloud: number; tempC: number | null; windMs: number | null };
export type SpotWeather = { hours: Hour[]; source: string; sourceUrl: string; licence: string; readAt: string; coversTo: string };

const Step = z.object({
  time: z.string(),
  data: z.object({
    instant: z.object({ details: z.object({ cloud_area_fraction: z.number().optional(), air_temperature: z.number().optional(), wind_speed: z.number().optional() }) }),
  }),
});
const Forecast = z.object({ properties: z.object({ timeseries: z.array(z.unknown()) }) });

export function parseMet(raw: unknown): Hour[] {
  const hours = Forecast.parse(raw).properties.timeseries.flatMap((s) => {
    const p = Step.safeParse(s);
    const d = p.success ? p.data.data.instant.details : null;
    if (!p.success || d?.cloud_area_fraction === undefined) return [];
    return [{ ms: Date.parse(p.data.time), cloud: Math.round(d.cloud_area_fraction), tempC: d.air_temperature ?? null, windMs: d.wind_speed ?? null }];
  });
  if (hours.length === 0) throw new Error("met: no cloud values");
  return hours;
}

const day = () => new Date().toISOString().slice(0, 10);
/** One more read today. False when today's cap is used up. */
async function underCap(): Promise<boolean> {
  const key = `spot:met-reads:${day()}`;
  try {
    const n = Number((await sharedStore.getCached(key)) ?? "0");
    if (n >= DAILY_CAP) return false;
    await sharedStore.setCached(key, String(n + 1), 2 * 86_400);
  } catch {
    /* a store that fails does not stop the read */
  }
  return true;
}

const cell = (v: number) => (Math.round(v / 0.02) * 0.02).toFixed(2);

export async function metWeather(lat: number, lng: number): Promise<SpotWeather | null> {
  const la = cell(lat), lo = cell(lng);
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${la}&lon=${lo}`;
  const met = await cached(`spot:met:${la},${lo}`, 3600, async () => {
    if (!(await underCap())) throw new Error("daily cap");
    return parseMet(JSON.parse(await getText("met.no", `spot forecast ${la},${lo}`, url, { ms: 6000, fixture: "met-rovaniemi.json" })));
  });
  if (!met) return null;
  return { hours: met.value, ...MET_SOURCE, sourceUrl: "https://api.met.no/weatherapi/locationforecast/2.0/documentation", readAt: met.readAt, coversTo: new Date(met.value[met.value.length - 1].ms).toISOString() };
}

export async function fmiWeather(lat: number, lng: number): Promise<SpotWeather | null> {
  const la = cell(lat), lo = cell(lng);
  const fmi = await cached(`spot:fmi:${la},${lo}`, 3600, async () => {
    const end = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 13) + ":00:00Z";
    const u = URLS.fmiCloud(Number(la), Number(lo), end);
    return parseFmiCloud(await getText("fmi", `spot cloud ${la},${lo}`, u, { ms: 8000, fixture: "fmi-cloud.xml" }), u, new Date().toISOString());
  });
  if (!fmi) return null;
  const hours = fmi.value.hours.map((h) => ({ ms: Date.parse(h.at), cloud: h.cloud, tempC: null, windMs: null }));
  return { hours, ...FMI_SOURCE, sourceUrl: fmi.value.sourceUrl, readAt: fmi.readAt, coversTo: new Date(hours[hours.length - 1].ms).toISOString() };
}

/** Both forecasts at one spot. They are different models and can disagree: the answer shows both. */
export async function spotForecasts(lat: number, lng: number) {
  const [met, fmi] = await Promise.all([metWeather(lat, lng), fmiWeather(lat, lng)]);
  return { met, fmi };
}
export type SpotForecasts = { met: SpotWeather | null; fmi: SpotWeather | null };

/** One series from both: where both give an hour the cloud is their mean. Temperature and wind come from MET. */
export function blend(f: SpotForecasts): SpotWeather | null {
  if (!f.met) return f.fmi;
  if (!f.fmi) return f.met;
  const other = new Map(f.fmi.hours.map((h) => [h.ms, h.cloud]));
  const hours = f.met.hours.map((h) => (other.has(h.ms) ? { ...h, cloud: Math.round((h.cloud + other.get(h.ms)!) / 2) } : h));
  return { ...f.met, hours };
}

/** Cloud in a window: mean, least, most, and the clearest run of `run` hours inside it. */
export function windowCloud(w: SpotWeather, fromMs: number, toMs: number, run = 2) {
  const inside = w.hours.filter((h) => h.ms >= fromMs - 30 * 60_000 && h.ms <= toMs);
  if (inside.length === 0) return null;
  const mean = Math.round(inside.reduce((a, h) => a + h.cloud, 0) / inside.length);
  let best = { from: inside[0].ms, to: inside[0].ms, mean: inside[0].cloud };
  for (let i = 0; i + run <= inside.length; i++) {
    const seg = inside.slice(i, i + run);
    const m = seg.reduce((a, h) => a + h.cloud, 0) / seg.length;
    // MET gives 6 hour steps further out: a run must not stretch over more than run * 3 hours
    if (seg[seg.length - 1].ms - seg[0].ms > run * 3 * 3_600_000) continue;
    if (m < best.mean || (best.from === best.to && i === 0)) best = { from: seg[0].ms, to: seg[seg.length - 1].ms, mean: Math.round(m) };
  }
  const mid = inside[Math.floor(inside.length / 2)];
  return {
    meanPercent: mean,
    minPercent: Math.min(...inside.map((h) => h.cloud)),
    maxPercent: Math.max(...inside.map((h) => h.cloud)),
    hoursRead: inside.length,
    clearest: best,
    tempC: mid.tempC,
    windMs: mid.windMs,
  };
}
