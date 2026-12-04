import { z } from "zod";
import { KpSchema, RIndexSchema, SkySchema, TrainsSchema, type Kp, type RIndex, type Sky, type Trains } from "@/tonight/shape";

export const ROVANIEMI = { lat: 66.5, lng: 25.73 };

async function call<T>(service: string, what: string, url: string, ms: number, read: (res: Response) => Promise<T>, headers?: Record<string, string>): Promise<T> {
  const started = Date.now();
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(ms), cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = await read(res);
    console.log(`${service} ${what} ${Date.now() - started}ms ok`);
    return out;
  } catch (e) {
    console.log(`${service} ${what} ${Date.now() - started}ms error ${(e as Error).message}`);
    throw e;
  }
}

const utc = (s: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s.replace(" ", "T")}Z`).toISOString();

const RailRow = z.object({
  stationShortCode: z.string(),
  type: z.string(),
  scheduledTime: z.string(),
  liveEstimateTime: z.string().optional(),
  actualTime: z.string().optional(),
  differenceInMinutes: z.number().optional(),
  cancelled: z.boolean().optional(),
});
const RailTrain = z.object({
  trainNumber: z.number(),
  trainType: z.string(),
  cancelled: z.boolean().optional(),
  timeTableRows: z.array(RailRow).min(1),
});

const RAIL_URL =
  "https://rata.digitraffic.fi/api/v1/live-trains/station/ROI?arriving_trains=10&arrived_trains=3&departing_trains=0&departed_trains=0&include_nonstopping=false&train_categories=Long-distance";

export async function fetchTrains(): Promise<Trains> {
  const raw = await call("digitraffic", "live-trains ROI", RAIL_URL, 6000, (r) => r.json(), {
    "Digitraffic-User": "Findland/findland.app 0.1",
    "Accept-Encoding": "gzip",
  });
  const arrivals = z
    .array(RailTrain)
    .parse(raw)
    .filter((t) => t.timeTableRows[0].stationShortCode === "HKI")
    .flatMap((t) => {
      const row = t.timeTableRows.find((r) => r.stationShortCode === "ROI" && r.type === "ARRIVAL");
      if (!row) return [];
      return [
        {
          train: `${t.trainType} ${t.trainNumber}`,
          scheduled: utc(row.scheduledTime),
          estimate: row.liveEstimateTime ? utc(row.liveEstimateTime) : undefined,
          actual: row.actualTime ? utc(row.actualTime) : undefined,
          lateMinutes: row.differenceInMinutes,
          cancelled: Boolean(t.cancelled || row.cancelled),
        },
      ];
    })
    .sort((a, b) => a.scheduled.localeCompare(b.scheduled));
  return TrainsSchema.parse({
    source: "Digitraffic / Fintraffic",
    sourceUrl: RAIL_URL,
    licence: "CC BY 4.0",
    fetchedAt: new Date().toISOString(),
    arrivals,
  });
}

const FMI_URL = `https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::forecast::harmonie::surface::point::simple&latlon=${ROVANIEMI.lat},${ROVANIEMI.lng}&parameters=TotalCloudCover,Temperature&timestep=60`;

export async function fetchSky(): Promise<Sky> {
  const xml = await call("fmi", "forecast Rovaniemi", FMI_URL, 12000, (r) => r.text());
  const byTime = new Map<string, { cloud?: number; temp?: number }>();
  const re = /<BsWfs:Time>([^<]+)<\/BsWfs:Time>\s*<BsWfs:ParameterName>([^<]+)<\/BsWfs:ParameterName>\s*<BsWfs:ParameterValue>([^<]+)<\/BsWfs:ParameterValue>/g;
  for (const m of xml.matchAll(re)) {
    const value = Number(m[3]);
    if (!Number.isFinite(value)) continue;
    const at = utc(m[1]);
    const slot = byTime.get(at) ?? {};
    if (m[2] === "TotalCloudCover") slot.cloud = value;
    if (m[2] === "Temperature") slot.temp = value;
    byTime.set(at, slot);
  }
  const hours = [...byTime.entries()]
    .flatMap(([at, v]) => (typeof v.cloud === "number" ? [{ at, cloud: v.cloud, temp: v.temp }] : []))
    .sort((a, b) => a.at.localeCompare(b.at));
  if (hours.length === 0) throw new Error("fmi forecast: no cloud values in the answer");
  return SkySchema.parse({
    source: "Finnish Meteorological Institute, Harmonie forecast",
    sourceUrl: FMI_URL,
    licence: "CC BY 4.0",
    fetchedAt: new Date().toISOString(),
    hours,
  });
}

const NOAA_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";
const KpRow = z.object({ time_tag: z.string(), kp: z.coerce.number(), noaa_scale: z.string().nullish() });

export async function fetchKp(): Promise<Kp> {
  const raw = await call("noaa", "kp forecast", NOAA_URL, 6000, (r) => r.json());
  // NOAA has served this file both as objects and as rows under a header row.
  const rows = z.array(z.unknown()).parse(raw).flatMap((r) => {
    const o = Array.isArray(r) ? { time_tag: r[0], kp: r[1], noaa_scale: r[3] } : r;
    const p = KpRow.safeParse(o);
    return p.success && Number.isFinite(p.data.kp) ? [p.data] : [];
  });
  if (rows.length === 0) throw new Error("noaa kp: no rows in the answer");
  return KpSchema.parse({
    source: "NOAA Space Weather Prediction Center",
    sourceUrl: NOAA_URL,
    licence: "US public data",
    fetchedAt: new Date().toISOString(),
    steps: rows.map((r) => ({ at: utc(r.time_tag), kp: r.kp, scale: r.noaa_scale ?? undefined })),
  });
}

const R_URL = "https://space.fmi.fi/MIRACLE/RWC/data/r_index_latest_fi.json";
const RStation = z.object({
  Aika: z.string(),
  "R-luku": z.number().nullable(),
  Leveyspiiri: z.number(),
  Pituuspiiri: z.number(),
  "Ylempi raja-arvo": z.number(),
  "Alempi raja-arvo": z.number(),
  Asema: z.string(),
});

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export async function fetchRIndex(): Promise<RIndex> {
  const raw = await call("fmi", "r-index latest", R_URL, 12000, (r) => r.json());
  const data = z.object({ data: z.record(z.string(), z.unknown()) }).parse(raw).data;
  const nearest = Object.values(data)
    .flatMap((s) => {
      const p = RStation.safeParse(s);
      return p.success && p.data["R-luku"] !== null ? [p.data] : [];
    })
    .map((s) => ({ s, km: km(ROVANIEMI, { lat: s.Leveyspiiri, lng: s.Pituuspiiri }) }))
    .sort((a, b) => a.km - b.km)[0];
  if (!nearest) throw new Error("fmi r-index: no station with a value");
  return RIndexSchema.parse({
    source: "Finnish Meteorological Institute, R-index",
    sourceUrl: R_URL,
    licence: "CC BY 4.0",
    fetchedAt: new Date().toISOString(),
    station: nearest.s.Asema,
    km: Math.round(nearest.km),
    measuredAt: utc(nearest.s.Aika.replace(/\+00:00$/, "")),
    r: nearest.s["R-luku"],
    lower: nearest.s["Alempi raja-arvo"],
    upper: nearest.s["Ylempi raja-arvo"],
  });
}
