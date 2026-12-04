import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { PLACES, findPlace, type AuroraPlace } from "@/aurora/facts";
import { addDays, cached, finnish, getText, isIsoDate, weekdayOf } from "@/atlas/net";
import { daylight } from "@/atlas/sun";

// Weather by hour from MET Norway, daylight, what to wear, public holidays and Sunday notes.
// MET Norway's terms (https://api.met.no/doc/TermsOfService): an identifying User-Agent (set in net.ts),
// at most 4 decimals in the coordinates, no reading more often than the data changes (kept 1 hour here),
// and credit to MET Norway with the licence. The northern lights belong to aurora_outlook, not to this tool.

export const MET = {
  source: "MET Norway (Norwegian Meteorological Institute), Locationforecast",
  licence: "CC BY 4.0 and NLOD 2.0",
  licenceUrl: "https://api.met.no/doc/License",
};

export const ConditionsInput = z.object({
  place: z.string().max(60).optional().describe("Place in Finnish Lapland. Default Rovaniemi"),
  days: z.number().int().min(1).max(9).optional().describe("How many days, 1 to 9. Default 3"),
  date: z.string().optional().describe("First day, YYYY-MM-DD. Default today. The forecast reaches about 9 days ahead"),
});

const Details = z.object({ precipitation_amount: z.number().optional() }).partial();
const Block = z.object({ summary: z.object({ symbol_code: z.string() }).partial().optional(), details: Details.optional() });
const Step = z.object({
  time: z.string(),
  data: z.object({
    instant: z.object({ details: z.object({ air_temperature: z.number(), wind_speed: z.number().optional(), cloud_area_fraction: z.number().optional() }) }),
    next_1_hours: Block.optional(),
    next_6_hours: Block.optional(),
  }),
});
const Forecast = z.object({ properties: z.object({ meta: z.object({ updated_at: z.string() }).partial().optional(), timeseries: z.array(z.unknown()) }) });

export type Hour = { date: string; time: string; tempC: number; feelsLikeC: number; windMs: number | null; snowOrRainMm: number | null; sky: string; hoursCovered: 1 | 6 };

/** Wind chill, the formula weather services use for cold air (valid at 10 C or colder with some wind). */
export function feelsLike(tempC: number, windMs: number | null): number {
  const kmh = (windMs ?? 0) * 3.6;
  if (tempC > 10 || kmh < 4.8) return Math.round(tempC);
  const v = Math.pow(kmh, 0.16);
  return Math.round(13.12 + 0.6215 * tempC - 11.37 * v + 0.3965 * tempC * v);
}

const SKY: [RegExp, string][] = [
  [/^clearsky/, "clear sky"],
  [/^fair/, "mostly clear"],
  [/^partlycloudy/, "partly cloudy"],
  [/^cloudy/, "cloudy"],
  [/^fog/, "fog"],
  [/^heavysnow/, "heavy snow"],
  [/^lightsnow/, "light snow"],
  [/^snow/, "snow"],
  [/^heavysleet/, "heavy sleet"],
  [/^lightsleet|^sleet/, "sleet"],
  [/^heavyrain/, "heavy rain"],
  [/^lightrain/, "light rain"],
  [/^rain/, "rain"],
];
export const skyWords = (code?: string) => (code ? (SKY.find(([re]) => re.test(code))?.[1] ?? code.replace(/_(day|night|polartwilight)$/, "")) : "not stated");

export function parseForecast(raw: unknown): { updatedAt?: string; hours: Hour[] } {
  const f = Forecast.parse(raw);
  const hours = f.properties.timeseries.flatMap((s) => {
    const p = Step.safeParse(s);
    if (!p.success) return [];
    const d = p.data.data;
    const block = d.next_1_hours ?? d.next_6_hours;
    const at = finnish(Date.parse(p.data.time));
    const wind = d.instant.details.wind_speed ?? null;
    return [
      {
        date: at.date,
        time: at.time,
        tempC: Math.round(d.instant.details.air_temperature),
        feelsLikeC: feelsLike(d.instant.details.air_temperature, wind),
        windMs: wind,
        snowOrRainMm: block?.details?.precipitation_amount ?? null,
        sky: skyWords(block?.summary?.symbol_code),
        hoursCovered: (d.next_1_hours ? 1 : 6) as 1 | 6,
      },
    ];
  });
  return { updatedAt: f.properties.meta?.updated_at, hours };
}

export async function forecast(place: AuroraPlace) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${place.lat.toFixed(4)}&lon=${place.lng.toFixed(4)}`;
  const read = await cached(`met:${place.name}`, 3600, async () => parseForecast(JSON.parse(await getText("met.no", `forecast ${place.name}`, url, { fixture: "met-rovaniemi.json" }))));
  return { url, read };
}

/** One line on what to wear. Findland's own rule from the coldest feels-like temperature of the day's waking hours. */
export function wearLine(feels: number, windMs: number): string {
  const wind = windMs >= 8 ? " The wind is strong: a windproof outer layer and a face cover matter most." : "";
  if (feels <= -25) return `Full arctic clothing: two base layers, a thick mid layer, padded jacket and trousers or a thermal overall, winter boots a size up with wool socks, mittens over gloves, hat, neck warmer, no bare skin.${wind}`;
  if (feels <= -15) return `Thermal base layer, wool or fleece mid layer, padded winter jacket and trousers, insulated boots with wool socks, mittens, hat and a neck warmer.${wind}`;
  if (feels <= -5) return `Base layer, warm mid layer, winter jacket, lined trousers or long johns, winter boots, gloves and a hat.${wind}`;
  if (feels <= 3) return `Winter jacket over a jumper, gloves and a hat, shoes with grip: it can be icy or slushy.${wind}`;
  if (feels <= 12) return `A jacket and a jumper, a rain layer if the sky says rain.${wind}`;
  return `Light clothes, plus a layer for the evening.${wind}`;
}

type HolidayFile = { source: string; sourceUrl: string; licence: string; readAt: string; holidays: { date: string; name: string }[] };
type ClimateFile = { source: string; sourceUrl: string; licence: string; readAt: string; typicalDailyHighC: number[]; rainMmPerDay: number[] };
const dataFile = async <T>(name: string) => JSON.parse(await readFile(path.join(process.cwd(), "data", "atlas", name), "utf8")) as T;

const NagerRow = z.object({ date: z.string(), name: z.string() });

/** Finnish public holidays for a year: read live from Nager.Date, else from the kept file. */
export async function holidays(year: number) {
  const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/FI`;
  const live = await cached(`holidays:${year}`, 7 * 86_400, async () => z.array(NagerRow).min(5).parse(JSON.parse(await getText("nager.date", `holidays FI ${year}`, url, { ms: 5000 }))));
  if (live) return { list: live.value, source: "Nager.Date public holidays", licence: "open source project, free API", sourceUrl: url, readAt: live.readAt };
  const kept = await dataFile<HolidayFile>("holidays-fi.json");
  return { list: kept.holidays, source: kept.source, licence: kept.licence, sourceUrl: kept.sourceUrl, readAt: kept.readAt };
}

// Read from Alko's own opening hours page on 4 December 2026.
const ALKO = { fact: 'Alko, the state alcohol shops, says: "All stores are closed on Sundays."', sourceUrl: "https://alko.fi/en/services/shopping-alko-store/opening-hours", readAt: "2026-12-04T08:45:00Z" };

export function closureNotes(date: string, holiday?: string) {
  const sunday = weekdayOf(date) === "Sunday";
  if (!sunday && !holiday) return undefined;
  return {
    line: `${holiday ? `${holiday} is a public holiday in Finland` : "It is a Sunday"}: many shops, offices and some restaurants and museums are closed or keep shorter hours. Opening hours for this day were not checked place by place: look at each business's hours (get_door) or ask it (ask_business).`,
    checked: sunday ? [ALKO] : [],
  };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Read-only. Weather by hour, daylight, what to wear and holidays for the next days.
export async function localConditions(input: z.infer<typeof ConditionsInput>, deps: { now?: () => number } = {}) {
  const place = findPlace(input.place);
  if (!place) return { error: `No conditions for "${input.place}" yet. Known places: ${PLACES.map((p) => p.name).join(", ")}.` };
  const now = (deps.now ?? (() => Date.now()))();
  const today = finnish(now).date;
  const first = input.date ?? today;
  if (!isIsoDate(first)) return { error: "date must be a day written as YYYY-MM-DD." };
  if (first < today) return { error: `${first} is in the past. Today is ${today} in Finland.` };
  const dates = Array.from({ length: input.days ?? 3 }, (_, i) => addDays(first, i));

  const [fc, hol, climate] = await Promise.all([
    forecast(place),
    holidays(Number(first.slice(0, 4))),
    place.name === "Rovaniemi" ? dataFile<ClimateFile>("rovaniemi.climate.json").catch(() => null) : null,
  ]);
  const holidayOn = (d: string) => hol.list.find((h) => h.date === d)?.name;
  const allHours = fc.read?.value.hours ?? [];
  const lastDay = allHours.at(-1)?.date;

  const days = dates.map((date) => {
    const hours = allHours.filter((h) => h.date === date && (date !== today || h.time >= finnish(now).time.slice(0, 2)));
    const light = daylight(place, date);
    const holiday = holidayOn(date);
    const base = { date, weekday: weekdayOf(date), holiday, daylight: light, closures: closureNotes(date, holiday) };
    if (hours.length === 0) {
      return { ...base, weather: "not checked", note: fc.read ? `The forecast reaches to ${lastDay}. No weather for this day yet.` : "The weather feed could not be read right now." };
    }
    const awake = hours.filter((h) => h.time >= "08:00" && h.time <= "23:00");
    const span = awake.length > 0 ? awake : hours;
    const coldest = Math.min(...span.map((h) => h.feelsLikeC));
    const wind = Math.max(...span.map((h) => h.windMs ?? 0));
    const stepped = hours.some((h) => h.hoursCovered === 6);
    return {
      ...base,
      tempMinC: Math.min(...hours.map((h) => h.tempC)),
      tempMaxC: Math.max(...hours.map((h) => h.tempC)),
      feelsLikeColdestC: coldest,
      windMaxMs: Math.round(wind * 10) / 10,
      snowOrRainMm: Math.round(hours.reduce((s, h) => s + (h.snowOrRainMm ?? 0), 0) * 10) / 10,
      wear: wearLine(coldest, wind),
      step: stepped ? "This far ahead the forecast comes in 6 hour steps, not by the hour." : "by the hour",
      hours: hours.map(({ time, tempC, feelsLikeC, windMs, snowOrRainMm, sky }) => ({ time, tempC, feelsLikeC, windMs, snowOrRainMm, sky })),
    };
  });

  const month = Number(first.slice(5, 7)) - 1;
  const nextHoliday = hol.list.find((h) => h.date >= first);
  return {
    place: place.name,
    timeZone: "Europe/Helsinki",
    weather: fc.read
      ? { ...MET, sourceUrl: fc.url, readAt: fc.read.readAt, forecastMadeAt: fc.read.value.updatedAt, credit: "Weather data from MET Norway." }
      : { ...MET, sourceUrl: fc.url, status: "not_checked", note: "MET Norway could not be read right now. No weather in this answer: say so and do not guess." },
    days,
    wearBasis: "The clothing line is Findland's own rule of thumb from the coldest feels-like temperature between 08:00 and 23:00. Feels-like is the standard wind chill formula. Not official advice.",
    holidays: {
      inTheseDays: dates.flatMap((d) => (holidayOn(d) ? [{ date: d, name: holidayOn(d) }] : [])),
      next: nextHoliday,
      source: hol.source,
      licence: hol.licence,
      sourceUrl: hol.sourceUrl,
      readAt: hol.readAt,
    },
    usualForTheMonth: climate
      ? {
          line: `A usual ${MONTHS[month]} day in Rovaniemi reaches about ${climate.typicalDailyHighC[month]} C, with about ${climate.rainMmPerDay[month]} mm of snow or rain a day (average of 2001 to 2025).`,
          source: climate.source,
          licence: climate.licence,
          sourceUrl: climate.sourceUrl,
          readAt: climate.readAt,
        }
      : undefined,
    northernLights: "Not in this tool. Call aurora_outlook for the chance each night.",
  };
}
