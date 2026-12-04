import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AuroraPlace } from "@/aurora/facts";
import {
  URLS,
  parseFmiCloud,
  parseKp,
  parseOpenMeteo,
  parseOutlook,
  parseOvation,
  parseRIndex,
  type AuroraData,
} from "@/aurora/sources";
import { sharedStore } from "@/store/shared";

// Reads the five feeds, each behind a cache: 15 minutes for what is happening now, 1 hour for forecasts.
// A feed that fails is left out for one minute and the answer says which one was missing.

const NOW_SECONDS = 15 * 60;
const FORECAST_SECONDS = 60 * 60;
const DOWN_SECONDS = 60;

// AURORA_FAKE=1 answers from the recorded files in src/aurora/fixtures, for work without a network.
const FIXTURES: [RegExp, string][] = [
  [/noaa-planetary-k-index-forecast/, "kp-forecast.json"],
  [/27-day-outlook/, "outlook27.txt"],
  [/ovation_aurora_latest/, "ovation.json"],
  [/r_index_latest/, "r-index.json"],
  [/opendata\.fmi\.fi/, "fmi-cloud.xml"],
  [/open-meteo/, "openmeteo.json"],
];

async function get(service: string, what: string, url: string, ms: number): Promise<string> {
  const started = Date.now();
  try {
    if (process.env.AURORA_FAKE === "1") {
      const file = FIXTURES.find(([re]) => re.test(url))?.[1];
      if (!file) throw new Error("no fixture");
      return await readFile(path.join(process.cwd(), "src", "aurora", "fixtures", file), "utf8");
    }
    const res = await fetch(url, { headers: { "User-Agent": "findland-aurora/0.1" }, signal: AbortSignal.timeout(ms), cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    console.log(`${service} ${what} ${Date.now() - started}ms ok`);
    return text;
  } catch (e) {
    console.log(`${service} ${what} ${Date.now() - started}ms error ${(e as Error).message}`);
    throw e;
  }
}

async function cached<T>(key: string, seconds: number, fetcher: () => Promise<T>): Promise<T | null> {
  const k = `aurora:${key}`;
  try {
    const hit = await sharedStore.getCached(k);
    if (hit) return JSON.parse(hit) as T;
    if (await sharedStore.getCached(`${k}:down`)) return null;
  } catch (e) {
    console.log(`aurora cache read ${key} error ${(e as Error).message}`);
  }
  try {
    const fresh = await fetcher();
    await sharedStore.setCached(k, JSON.stringify(fresh), seconds).catch(() => {});
    return fresh;
  } catch {
    await sharedStore.setCached(`${k}:down`, "1", DOWN_SECONDS).catch(() => {});
    return null;
  }
}

const now = () => new Date().toISOString();

export async function loadAurora(place: AuroraPlace): Promise<AuroraData> {
  const at = `${place.lat},${place.lng}`;
  const [kp, outlook, cloud, nowcast, magnetic] = await Promise.all([
    cached("kp", FORECAST_SECONDS, async () => parseKp(JSON.parse(await get("noaa", "kp forecast", URLS.kp, 8000)), now())),
    cached("outlook27", FORECAST_SECONDS, async () => parseOutlook(await get("noaa", "27 day outlook", URLS.outlook, 8000), now())),
    cached(`cloud:${at}`, FORECAST_SECONDS, async () => {
      const end = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 13) + ":00:00Z";
      const fmi = URLS.fmiCloud(place.lat, place.lng, end);
      try {
        return parseFmiCloud(await get("fmi", `cloud forecast ${place.name}`, fmi, 10000), fmi, now());
      } catch {
        const om = URLS.openMeteo(place.lat, place.lng);
        return parseOpenMeteo(JSON.parse(await get("open-meteo", `cloud forecast ${place.name}`, om, 8000)), om, now());
      }
    }),
    cached(`ovation:${at}`, NOW_SECONDS, async () => parseOvation(JSON.parse(await get("noaa", "ovation nowcast", URLS.ovation, 12000)), place, now())),
    cached(`rindex:${at}`, NOW_SECONDS, async () => parseRIndex(JSON.parse(await get("fmi", "r-index latest", URLS.rindex, 10000)), place, now())),
  ]);
  return { kp, outlook, cloud, nowcast, magnetic };
}
