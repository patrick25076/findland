import type { z } from "zod";
import { readTown, type MapDoor } from "@/app/live/town-file";
import { reachWords } from "@/outreach/words";
import { sharedStore } from "@/store/shared";
import { SAMPLE } from "@/tonight/sample";
import { fetchKp, fetchRIndex, fetchSky, fetchTrains, km } from "@/tonight/sources";
import {
  KpSchema,
  RIndexSchema,
  SkySchema,
  SOURCE_NAMES,
  TrainsSchema,
  type Kp,
  type RIndex,
  type Sky,
  type SourceName,
  type Tonight,
  type TonightDoor,
  type Trains,
} from "@/tonight/shape";

const CACHE_SECONDS = 600;
const DOWN_SECONDS = 60;
const STATION = { lat: 66.4979, lng: 25.7102 };
const NEAR_KM = 3;
const HOUR = 3_600_000;

const SOURCES = {
  trains: { fetch: fetchTrains, schema: TrainsSchema },
  sky: { fetch: fetchSky, schema: SkySchema },
  kp: { fetch: fetchKp, schema: KpSchema },
  rindex: { fetch: fetchRIndex, schema: RIndexSchema },
} satisfies Record<SourceName, { fetch: () => Promise<unknown>; schema: z.ZodType }>;

type Data = { trains: Trains; sky: Sky; kp: Kp; rindex: RIndex };

async function cached<N extends SourceName>(name: N): Promise<Data[N] | null> {
  const schema = SOURCES[name].schema as unknown as z.ZodType<Data[N]>;
  if (process.env.TONIGHT_FAKE === "1") return schema.parse({ ...SAMPLE[name], fetchedAt: new Date().toISOString() });
  const key = `tonight:${name}`;
  try {
    const hit = await sharedStore.getCached(key);
    if (hit) {
      const p = schema.safeParse(JSON.parse(hit));
      if (p.success) return p.data;
    }
    if (await sharedStore.getCached(`${key}:down`)) return null;
  } catch (e) {
    console.log(`tonight cache read ${name} error ${(e as Error).message}`);
  }
  try {
    const fresh = (await SOURCES[name].fetch()) as Data[N];
    await sharedStore.setCached(key, JSON.stringify(fresh), CACHE_SECONDS).catch(() => {});
    return fresh;
  } catch {
    await sharedStore.setCached(`${key}:down`, "1", DOWN_SECONDS).catch(() => {});
    return null;
  }
}

function helsinki(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Helsinki",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(d)
      .map((x) => [x.type, Number(x.value)]),
  );
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute };
}

function helsinkiHour(now: Date, hour: number, addDays = 0): Date {
  const p = helsinki(now);
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - Math.floor(now.getTime() / 60_000) * 60_000;
  return new Date(Date.UTC(p.y, p.m - 1, p.d + addDays, hour) - offset);
}

export function clock(iso: string): string {
  const p = helsinki(new Date(iso));
  return `${String(p.h).padStart(2, "0")}:${String(p.min).padStart(2, "0")}`;
}

// Tonight runs from 18:00 to 06:00 Finnish time. After midnight it is the rest of the same night.
function tonightWindow(now: Date): { from: Date; to: Date } {
  if (helsinki(now).h < 6) return { from: now, to: helsinkiHour(now, 6) };
  const six = helsinkiHour(now, 18);
  return { from: six > now ? six : now, to: helsinkiHour(now, 6, 1) };
}

async function doors(): Promise<{ near: TonightDoor[]; inTown: TonightDoor[]; tours: TonightDoor[] } | null> {
  try {
    // The same doors and the same rule as the map and the headline: the whole town, the store's copy on top,
    // bookable when the tools can send a request or hand over the business's own booking link.
    const [town, stored] = await Promise.all([readTown("rovaniemi"), sharedStore.listDoors().catch(() => [])]);
    const all = new Map<string, MapDoor>(town.doors.map((d) => [d.id, d]));
    for (const d of stored) all.set(d.id, { ...all.get(d.id), ...d });
    const list = [...all.values()];
    const view = (d: MapDoor): TonightDoor => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      bookable: reachWords(d).bookable,
      website: d.website,
    });
    const bookableFirst = (a: TonightDoor, b: TonightDoor) => Number(b.bookable) - Number(a.bookable);
    const placed = (d: MapDoor): d is MapDoor & { lat: number; lng: number } =>
      (d.placed === "geocoded" || d.placed === "osm") && typeof d.lat === "number" && typeof d.lng === "number";
    return {
      inTown: list.map(view).filter((d) => d.bookable),
      near: list
        .filter((d) => placed(d) && km(STATION, d) <= NEAR_KM)
        .map(view)
        .sort(bookableFirst),
      tours: list.filter((d) => d.kind === "northern lights tour").map(view).sort(bookableFirst),
    };
  } catch (e) {
    console.log(`tonight town file error ${(e as Error).message}`);
    return null;
  }
}

const AURORA_LINE: Record<string, string> = {
  "clear active": "Clear sky and active aurora forecast tonight",
  "clear fair": "Clear sky tonight, fair chance of northern lights",
  "clear low": "Clear sky tonight, quiet aurora forecast",
  "partly active": "Partly cloudy tonight, active aurora forecast",
  "partly fair": "Partly cloudy tonight, some chance of northern lights",
  "partly low": "Partly cloudy tonight, low chance",
};

export function switchedOff(extra?: string | null): Set<SourceName> {
  const words = `${process.env.TONIGHT_OFF ?? ""},${extra ?? ""}`.toLowerCase().split(",").map((w) => w.trim());
  return new Set(SOURCE_NAMES.filter((n) => words.includes(n)));
}

export async function getTonight(off: Set<SourceName> = switchedOff()): Promise<Tonight> {
  const now = new Date();
  const window = tonightWindow(now);
  const get = <N extends SourceName>(n: N) => (off.has(n) ? Promise.resolve(null) : cached(n));
  const [trains, sky, kp, rindex, town] = await Promise.all([get("trains"), get("sky"), get("kp"), get("rindex"), doors()]);

  const out: Tonight = {
    town: "Rovaniemi",
    now: now.toISOString(),
    window: { from: window.from.toISOString(), to: window.to.toISOString() },
    left_out: [],
  };
  const got = { trains, sky, kp, rindex };
  for (const n of SOURCE_NAMES) {
    if (off.has(n)) out.left_out.push({ source: n, why: "switched off" });
    else if (!got[n]) out.left_out.push({ source: n, why: "failed" });
  }

  if (trains) {
    const upcoming = trains.arrivals.filter(
      (t) => !t.cancelled && !t.actual && Date.parse(t.estimate ?? t.scheduled) > now.getTime(),
    );
    out.trains = { ...trains, arrivals: upcoming.slice(0, 3), next: upcoming[0] };
  }

  if (sky) {
    const hours = sky.hours.filter((h) => {
      const t = Date.parse(h.at);
      return t >= window.from.getTime() - HOUR / 2 && t <= window.to.getTime();
    });
    if (hours.length > 0) {
      const clouds = hours.map((h) => h.cloud);
      const temps = hours.flatMap((h) => (typeof h.temp === "number" ? [h.temp] : []));
      const clear = hours.filter((h) => h.cloud <= 25);
      const mean = clouds.reduce((s, c) => s + c, 0) / clouds.length;
      out.sky = {
        ...sky,
        hours,
        cloudMin: Math.round(Math.min(...clouds)),
        cloudMax: Math.round(Math.max(...clouds)),
        tempMin: temps.length ? Math.round(Math.min(...temps)) : undefined,
        tempMax: temps.length ? Math.round(Math.max(...temps)) : undefined,
        clearFrom: clear[0]?.at,
        verdict: clear.length * 2 >= hours.length ? "clear" : clear.length > 0 || mean < 70 ? "partly" : "cloudy",
      };
    } else out.left_out.push({ source: "sky", why: "failed" });
  }

  if (kp) {
    const steps = kp.steps.filter((s) => {
      const t = Date.parse(s.at);
      return t + 3 * HOUR > window.from.getTime() && t < window.to.getTime();
    });
    if (steps.length > 0) {
      const top = steps.reduce((a, b) => (b.kp > a.kp ? b : a));
      out.kp = {
        ...kp,
        steps,
        max: top.kp,
        maxAt: top.at,
        scale: top.scale,
        verdict: top.kp >= 4 ? "active" : top.kp >= 2.5 ? "fair" : "low",
      };
    } else out.left_out.push({ source: "kp", why: "failed" });
  }

  if (rindex) {
    out.rindex = {
      ...rindex,
      verdict: rindex.r >= rindex.upper ? "likely" : rindex.r >= rindex.lower ? "possible" : "unlikely",
    };
  }

  if (out.sky && out.kp) {
    const s = out.sky.verdict;
    const k = out.kp.verdict;
    out.aurora = {
      line: s === "cloudy" ? "Cloudy tonight, low chance" : AURORA_LINE[`${s} ${k}`],
      good: (s === "clear" && k !== "low") || (s === "partly" && k === "active"),
      rule: "Sky: clear when at least half of tonight's hours have 25 % cloud or less, cloudy when none has and the mean is 70 % or more. Aurora: active at Kp 4 or more, fair at 2.5 or more. A good night is a clear sky with fair or active, or a partly cloudy sky with active.",
    };
  }

  if (out.trains?.next && town) {
    const arrives = out.trains.next.estimate ?? out.trains.next.scheduled;
    const from = new Date(Math.ceil((Date.parse(arrives) + HOUR) / HOUR) * HOUR).toISOString();
    const nearBookable = town.near.filter((d) => d.bookable);
    const bookable = nearBookable.length > 0 ? nearBookable : town.inTown;
    const n = bookable.length;
    const where = nearBookable.length > 0 ? "near the station" : "in Rovaniemi";
    const head = `Your train arrives ${clock(arrives)}.`;
    out.suggestion = {
      line:
        n > 0
          ? `${head} ${n} ${n === 1 ? "business" : "businesses"} ${where} can take a booking request from ${clock(from)}.`
          : `${head} ${town.near.length} businesses near the station are listed. None of them can be reached by an assistant yet.`,
      trainArrives: arrives,
      from,
      nearStation: town.near.length,
      bookable,
      rule: `Near the station means within ${NEAR_KM} km of it, for businesses with a known position in the town file. A business counts when an assistant can book it: a request can go out by call or web form, or it has its own online booking link. When none near the station counts, the businesses in the town are counted and the line says "in Rovaniemi". The time is one hour after arrival, rounded up to the full hour. The owner still confirms every request.`,
    };
  }

  if (out.aurora?.good && town && town.tours.length > 0) {
    const n = town.tours.filter((d) => d.bookable).length;
    out.tours = {
      line: `Northern lights tours tonight: ${town.tours.length} listed, ${n} can be booked through assistants.`,
      doors: town.tours,
    };
  }

  return out;
}
