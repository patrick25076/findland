import { z } from "zod";

// One reader per public feed. Each returns plain data with the address it came from and the time it was read.
// Parsers are separate from the network so the tests run on recorded answers.

export type Sourced = { source: string; sourceUrl: string; licence: string; readAt: string };

export type KpForecast = Sourced & { steps: { at: string; kp: number; predicted: boolean }[] };
export type KpOutlook = Sourced & { issued?: string; days: { date: string; kp: number }[] };
export type Cloud = Sourced & { hours: { at: string; cloud: number }[] };
export type Nowcast = Sourced & { observedAt: string; forecastFor: string; overhead: number; north: { percent: number; km: number } };
export type Magnetic = Sourced & {
  stations: { station: string; lat: number; km: number; measuredAt: string; r: number; lower: number; upper: number }[];
};

export type AuroraData = {
  kp: KpForecast | null;
  outlook: KpOutlook | null;
  cloud: Cloud | null;
  nowcast: Nowcast | null;
  magnetic: Magnetic | null;
};

export const URLS = {
  kp: "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json",
  outlook: "https://services.swpc.noaa.gov/text/27-day-outlook.txt",
  ovation: "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json",
  rindex: "https://space.fmi.fi/MIRACLE/RWC/data/r_index_latest_en.json",
  fmiCloud: (lat: number, lng: number, end: string) =>
    `https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::forecast::edited::weather::scandinavia::point::simple&latlon=${lat},${lng}&parameters=TotalCloudCover&timestep=60&endtime=${end}`,
  openMeteo: (lat: number, lng: number) =>
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=cloud_cover&forecast_days=7&timezone=UTC`,
};

const NOAA = { source: "NOAA Space Weather Prediction Center", licence: "US government public data, credit NOAA SWPC" };
const FMI = { source: "Finnish Meteorological Institute", licence: "CC BY 4.0" };

const utc = (s: string) => new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s.replace(" ", "T")}Z`).toISOString();

const KpRow = z.object({ time_tag: z.string(), kp: z.coerce.number(), observed: z.string().nullish() });

export function parseKp(raw: unknown, readAt: string): KpForecast {
  // NOAA has served this file both as objects and as rows under a header row.
  const steps = z.array(z.unknown()).parse(raw).flatMap((r) => {
    const p = KpRow.safeParse(Array.isArray(r) ? { time_tag: r[0], kp: r[1], observed: r[2] } : r);
    return p.success && Number.isFinite(p.data.kp) ? [{ at: utc(p.data.time_tag), kp: p.data.kp, predicted: p.data.observed === "predicted" }] : [];
  });
  if (steps.length === 0) throw new Error("noaa kp: no rows in the answer");
  return { ...NOAA, source: `${NOAA.source}, 3 day Kp forecast`, sourceUrl: URLS.kp, readAt, steps };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function parseOutlook(text: string, readAt: string): KpOutlook {
  const days = [...text.matchAll(/^(\d{4}) (\w{3}) (\d{2})\s+\d+\s+\d+\s+(\d+)\s*$/gm)].flatMap((m) => {
    const month = MONTHS.indexOf(m[2]);
    return month < 0 ? [] : [{ date: `${m[1]}-${String(month + 1).padStart(2, "0")}-${m[3]}`, kp: Number(m[4]) }];
  });
  if (days.length === 0) throw new Error("noaa 27 day outlook: no rows in the answer");
  const issued = text.match(/^:Issued: (\d{4}) (\w{3}) (\d{2})/m);
  return {
    ...NOAA,
    source: `${NOAA.source}, 27 day outlook`,
    sourceUrl: URLS.outlook,
    readAt,
    issued: issued ? `${issued[1]}-${String(MONTHS.indexOf(issued[2]) + 1).padStart(2, "0")}-${issued[3]}` : undefined,
    days,
  };
}

export function parseFmiCloud(xml: string, url: string, readAt: string): Cloud {
  const re = /<BsWfs:Time>([^<]+)<\/BsWfs:Time>\s*<BsWfs:ParameterName>TotalCloudCover<\/BsWfs:ParameterName>\s*<BsWfs:ParameterValue>([^<]+)<\/BsWfs:ParameterValue>/g;
  const hours = [...xml.matchAll(re)].flatMap((m) => (Number.isFinite(Number(m[2])) ? [{ at: utc(m[1]), cloud: Math.round(Number(m[2])) }] : []));
  if (hours.length === 0) throw new Error("fmi forecast: no cloud values in the answer");
  return { ...FMI, source: `${FMI.source} open data, weather forecast`, sourceUrl: url, readAt, hours };
}

const OpenMeteo = z.object({ hourly: z.object({ time: z.array(z.string()), cloud_cover: z.array(z.number().nullable()) }) });

export function parseOpenMeteo(raw: unknown, url: string, readAt: string): Cloud {
  const h = OpenMeteo.parse(raw).hourly;
  const hours = h.time.flatMap((t, i) => {
    const c = h.cloud_cover[i];
    return typeof c === "number" ? [{ at: utc(t), cloud: Math.round(c) }] : [];
  });
  if (hours.length === 0) throw new Error("open-meteo: no cloud values in the answer");
  return { source: "Open-Meteo (used because the FMI forecast did not answer)", licence: "CC BY 4.0", sourceUrl: url, readAt, hours };
}

const Ovation = z.object({
  "Observation Time": z.string(),
  "Forecast Time": z.string(),
  coordinates: z.array(z.tuple([z.number(), z.number(), z.number()])),
});

/** NOAA's OVATION map gives a percent for each whole degree. We keep the cell over the place and the best cell to its north. */
export function parseOvation(raw: unknown, place: { lat: number; lng: number }, readAt: string): Nowcast {
  const o = Ovation.parse(raw);
  const lon = ((Math.round(place.lng) % 360) + 360) % 360;
  const lat = Math.round(place.lat);
  const column = new Map(o.coordinates.filter((c) => c[0] === lon).map((c) => [c[1], c[2]]));
  const overhead = column.get(lat);
  if (overhead === undefined) throw new Error("noaa ovation: no value for this place");
  let north = { percent: overhead, km: 0 };
  for (let d = 1; d <= 8; d++) {
    const v = column.get(lat + d);
    if (v !== undefined && v > north.percent) north = { percent: v, km: Math.round(d * 111) };
  }
  return {
    ...NOAA,
    source: `${NOAA.source}, OVATION aurora model`,
    sourceUrl: URLS.ovation,
    readAt,
    observedAt: utc(o["Observation Time"]),
    forecastFor: utc(o["Forecast Time"]),
    overhead,
    north,
  };
}

const RStation = z.object({
  Time: z.string(),
  "R-index": z.number().nullable(),
  "Geographic latitude": z.number(),
  "Geographic longitude": z.number(),
  "Limit value lower": z.number(),
  "Limit value higher": z.number(),
  Station: z.string(),
});

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** FMI says to watch the station closest in latitude and the next one to the north. We keep the two nearest with a value. */
export function parseRIndex(raw: unknown, place: { lat: number; lng: number }, readAt: string): Magnetic {
  const data = z.object({ data: z.record(z.string(), z.unknown()) }).parse(raw).data;
  const stations = Object.values(data)
    .flatMap((s) => {
      const p = RStation.safeParse(s);
      if (!p.success || p.data["R-index"] === null) return [];
      const d = p.data;
      return [
        {
          station: d.Station,
          lat: d["Geographic latitude"],
          km: Math.round(km(place, { lat: d["Geographic latitude"], lng: d["Geographic longitude"] })),
          measuredAt: utc(d.Time),
          r: d["R-index"] as number,
          lower: d["Limit value lower"],
          upper: d["Limit value higher"],
        },
      ];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, 2);
  if (stations.length === 0) throw new Error("fmi r-index: no station with a value");
  return { ...FMI, source: `${FMI.source}, R-index (magnetic activity in Finland)`, sourceUrl: URLS.rindex, readAt, stations };
}
