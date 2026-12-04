import { clockOf, type Source } from "@/live/net";

// Two official warning feeds, both CC BY 4.0:
// 1. FMI weather warnings (CAP), kept when the warned area lists Rovaniemi municipality.
// 2. Digitraffic traffic announcements within 60 km of the town (accidents, closures, animals on the road).
// Their text is outside text: the caller cleans it before it enters an answer.

export const WARNINGS_SOURCE: Source = {
  key: "fmi-warnings",
  url: "https://alerts.fmi.fi/cap/feed/atom_en-GB.xml",
  ttl: 600,
  cap: 200,
  ms: 8000,
};
export const FMI_WARNINGS = { name: "Finnish Meteorological Institute weather warnings", url: "https://en.ilmatieteenlaitos.fi/warnings", licence: "CC BY 4.0" };
export const TRAFFIC_SOURCE: Source = {
  key: "traffic-messages",
  url: "https://tie.digitraffic.fi/api/traffic-message/v1/messages?inactiveHours=0&includeAreaGeometry=false&situationType=TRAFFIC_ANNOUNCEMENT",
  ttl: 180,
  cap: 400,
  ms: 8000,
  headers: { "Accept-Encoding": "gzip" },
};
export const DIGITRAFFIC_MESSAGES = { name: "Fintraffic Digitraffic traffic messages", url: "https://www.digitraffic.fi/en/road-traffic/", licence: "CC BY 4.0" };

export type Warning = {
  headline: string;
  color: string | null;
  severity: string | null;
  from: string | null;
  until: string | null;
  untilMs: number | null;
  text: string;
  impacts: string;
  cause: string;
};

const tag = (block: string, name: string) => {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block);
  return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
};
const unescapeXml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const param = (info: string, name: string) => {
  const m = new RegExp(`<valueName>${name}</valueName>\\s*<value>([\\s\\S]*?)</value>`).exec(info);
  return m ? unescapeXml(m[1].trim()) : "";
};

/** Warnings in the feed that name Rovaniemi, English text when the feed has it. */
export function parseWarnings(xml: string): Warning[] {
  const out: Warning[] = [];
  for (const entry of xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? []) {
    const infos = entry.match(/<info>[\s\S]*?<\/info>/g) ?? [];
    const info = infos.find((i) => /<language>en/i.test(i)) ?? infos[0];
    if (!info || !/<areaDesc>\s*Rovaniemi\s*<\/areaDesc>/i.test(info)) continue;
    const until = tag(info, "expires");
    out.push({
      headline: unescapeXml(tag(info, "headline")),
      color: param(info, "color") || null,
      severity: tag(info, "severity") || null,
      from: clockOf(tag(info, "onset")),
      until: clockOf(until),
      untilMs: Number.isFinite(Date.parse(until)) ? Date.parse(until) : null,
      text: unescapeXml(tag(info, "description")),
      impacts: param(info, "typicalImpacts"),
      cause: param(info, "eventCause"),
    });
  }
  return out;
}

export type Announcement = { title: string; where: string; since: string | null; kind: string; kmFromTown: number; things: string[] };

const LAT = 66.5039;
const LNG = 25.7294;
const km = (lng: number, lat: number) => Math.round(Math.hypot((lng - LNG) * Math.cos((LAT * Math.PI) / 180), lat - LAT) * 111);

function points(c: unknown, acc: [number, number][] = []): [number, number][] {
  if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") acc.push([c[0], c[1]]);
  else if (Array.isArray(c)) for (const x of c) points(x, acc);
  return acc;
}

export function parseTraffic(text: string, radiusKm = 60): Announcement[] {
  const json = JSON.parse(text) as { features?: { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> }[] };
  const out: Announcement[] = [];
  for (const f of json.features ?? []) {
    const p = f.properties ?? {};
    const d = Math.min(...points(f.geometry?.coordinates).map(([lng, lat]) => km(lng, lat)));
    if (!Number.isFinite(d) || d > radiusKm) continue;
    const a = ((p.announcements as Record<string, unknown>[] | undefined) ?? [])[0];
    if (!a) continue;
    const loc = (a.location as { description?: string } | undefined)?.description ?? "";
    const features = ((a.features as { name?: string }[] | undefined) ?? []).map((x) => x.name ?? "").filter(Boolean);
    const start = (a.timeAndDuration as { startTime?: string } | undefined)?.startTime;
    out.push({
      title: String(a.title ?? "").trim(),
      where: loc.replace(/\s+/g, " ").trim(),
      since: start ? clockOf(start) : null,
      kind: String(p.trafficAnnouncementType ?? "GENERAL").toLowerCase().replace(/_/g, " "),
      kmFromTown: d,
      things: features,
    });
  }
  return out.sort((a, b) => a.kmFromTown - b.kmFromTown).slice(0, 5);
}
