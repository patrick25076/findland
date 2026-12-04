import { crossings, moonAltitude, moonLit, moonPhaseName, sunAltitude } from "@/aurora/astro";
import { BEST_MONTHS_FMI, FMI_HOW_OFTEN, shareOfClearNights, thresholdFor, type AuroraPlace } from "@/aurora/facts";
import type { AuroraData, Sourced } from "@/aurora/sources";

// Builds the answer from what the feeds gave. No network here: the same input always gives the same answer.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Dark enough: the sun is more than 12 degrees below the horizon (the end of nautical twilight).
export const DARK_SUN_DEGREES = -12;
const TZ = "Europe/Helsinki";

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

export function local(ms: number) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), hhmm: `${p.hour}:${p.minute}`, y: Number(p.year), m: Number(p.month), d: Number(p.day) };
}

/** The UTC time of 12:00 in Finland on a local date. */
function localNoon(y: number, m: number, d: number): number {
  const guess = Date.UTC(y, m - 1, d, 12);
  const l = local(guess);
  return guess - (Date.UTC(l.y, l.m - 1, l.d, l.hour) - guess);
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const src = (s: Sourced) => ({ source: s.source, sourceUrl: s.sourceUrl, licence: s.licence, readAt: s.readAt });

export type Chance = "very good" | "good" | "fair" | "low" | "very low" | "none" | "unknown";
type Activity = "high" | "moderate" | "low";

type HourRow = { at: number; kp?: number; kpRough: boolean; cloud?: number };

function activityOf(kp: number, need: number): Activity {
  if (kp >= need + 2) return "high";
  if (kp >= need) return "moderate";
  return "low";
}

const ACTIVITY_WORDS: Record<Activity, string> = {
  high: "high: the aurora band reaches over and south of here, bright and moving",
  moderate: "moderate: the aurora band reaches overhead",
  low: "low: aurora stays faint and low in the northern sky",
};

function chanceOf(activity: Activity | undefined, cloud: number | undefined): Chance {
  if (activity === undefined) return "unknown";
  if (cloud === undefined) return activity === "high" ? "good" : activity === "moderate" ? "fair" : "low";
  if (cloud <= 30) return activity === "high" ? "very good" : activity === "moderate" ? "good" : "low";
  if (cloud <= 60) return activity === "high" ? "good" : activity === "moderate" ? "fair" : "low";
  if (cloud < 90) return activity === "high" ? "fair" : activity === "moderate" ? "low" : "very low";
  return "very low";
}

function skyWords(cloud: number): string {
  if (cloud <= 30) return "clear";
  if (cloud <= 60) return "broken cloud";
  if (cloud < 90) return "mostly cloudy";
  return "solid cloud";
}

function timeWeight(hour: number): number {
  if (hour >= 21 || hour < 2) return 1;
  if (hour >= 19 || hour < 5) return 0.7;
  return 0.45;
}

function buildNight(place: AuroraPlace, data: AuroraData, nowMs: number, noon: number, index: number) {
  const need = thresholdFor(place).kpForOverhead;
  const night = local(noon).date;
  const day = dayFmt.format(new Date(noon));
  const label = index === 0 ? `tonight, ${day}` : index === 1 ? `tomorrow night, ${day}` : day.replace(" ", " night, ");
  const from = Math.max(noon, Math.floor(nowMs / HOUR) * HOUR);
  const to = noon + DAY;

  const cloudAt = new Map((data.cloud?.hours ?? []).map((h) => [Date.parse(h.at), h.cloud]));
  const steps = (data.kp?.steps ?? []).map((s) => ({ at: Date.parse(s.at), kp: s.kp }));
  const daily = new Map((data.outlook?.days ?? []).map((d) => [d.date, d.kp]));

  const hours: HourRow[] = [];
  for (let t = Math.ceil(from / HOUR) * HOUR; t < to; t += HOUR) {
    if (sunAltitude(t + HOUR / 2, place) >= DARK_SUN_DEGREES) continue;
    const step = steps.find((s) => t >= s.at && t < s.at + 3 * HOUR);
    const rough = step ? undefined : daily.get(new Date(t).toISOString().slice(0, 10));
    hours.push({ at: t, kp: step?.kp ?? rough, kpRough: !step, cloud: cloudAt.get(t) });
  }

  const moonAt = hours.length ? hours[Math.floor(hours.length / 2)].at : noon + DAY / 2;
  const lit = moonLit(moonAt);
  // Moonrise and moonset count only inside the dark hours: in daylight the moon does not matter.
  const darkStart = hours.length ? hours[0].at : noon;
  const darkEnd = hours.length ? hours[hours.length - 1].at + HOUR : to;
  const ups = crossings(darkStart, darkEnd, (t) => moonAltitude(t, place), 0);
  const moonUpAtStart = moonAltitude(darkStart, place) > 0;
  const moonTimes = ups.map((c) => `${c.rising ? "rises" : "sets"} at ${local(c.at).hhmm}`);
  const moon = {
    litPercent: Math.round(lit.fraction * 100),
    phase: moonPhaseName(lit.fraction, lit.waxing),
    rises: ups.filter((c) => c.rising).map((c) => new Date(c.at).toISOString()),
    sets: ups.filter((c) => !c.rising).map((c) => new Date(c.at).toISOString()),
    line: "",
  };
  const moonWhen = moonTimes.length ? moonTimes.join(", ") : moonUpAtStart ? "up through all the dark hours" : "below the horizon through all the dark hours";
  moon.line = `Moon: ${moon.phase}, ${moon.litPercent} % lit, ${moonWhen}.`;

  if (hours.length === 0) {
    return {
      night,
      label,
      rough: false,
      chance: "none" as Chance,
      chanceLine: "None: the sky does not get dark enough this night.",
      advice: "The sky does not get dark enough this night, so no aurora can be seen. The dark season in Lapland runs from late August to mid April.",
      darkness: { darkHours: 0, rule: `dark means the sun is more than ${-DARK_SUN_DEGREES} degrees below the horizon`, moon, source: "computed by Findland from the place and the date" },
    };
  }

  // The best 3 hours in a row: most activity, least cloud, closest to the hours FMI names as the usual ones.
  const score = (h: HourRow) => (0.5 + (h.kp ?? 1)) * (0.05 + (h.cloud === undefined ? 0.5 : 1 - h.cloud / 100)) * timeWeight(local(h.at).hour);
  const span = Math.min(3, hours.length);
  let bestAt = 0;
  let bestScore = -1;
  for (let i = 0; i + span <= hours.length; i++) {
    const s = hours.slice(i, i + span).reduce((a, h) => a + score(h), 0);
    if (s > bestScore) [bestScore, bestAt] = [s, i];
  }
  const best = hours.slice(bestAt, bestAt + span);
  const bestFrom = local(best[0].at).hhmm;
  const bestTo = local(best[best.length - 1].at + HOUR).hhmm;

  const kps = best.flatMap((h) => (h.kp === undefined ? [] : [h.kp]));
  const kp = kps.length ? round1(Math.max(...kps)) : undefined;
  const rough = hours.filter((h) => h.kpRough).length * 2 > hours.length;
  const activity = kp === undefined ? undefined : activityOf(kp, need);

  const bestClouds = best.flatMap((h) => (h.cloud === undefined ? [] : [h.cloud]));
  const allClouds = hours.flatMap((h) => (h.cloud === undefined ? [] : [h.cloud]));
  const cloudKnown = bestClouds.length === best.length;
  const cloudMean = cloudKnown ? Math.round(mean(bestClouds)) : undefined;
  const solidAllNight = allClouds.length === hours.length && Math.min(...allClouds) >= 90;
  const chance = solidAllNight ? "very low" : chanceOf(activity, cloudMean);

  const moonUpInBest = best.some((h) => moonAltitude(h.at + HOUR / 2, place) > 0);
  const brightMoon = moonUpInBest && lit.fraction >= 0.6;

  const kpWords =
    kp === undefined
      ? "no Kp forecast was available"
      : `${rough ? "largest Kp of the day about" : "Kp"} ${kp} expected (${place.name} needs ${need} for aurora overhead)`;
  const cloudWords = cloudMean === undefined ? "cloud cover unknown" : `${cloudMean} % cloud`;
  const chanceLine = `${chance[0].toUpperCase()}${chance.slice(1)}: ${kpWords}, ${cloudWords} at ${bestFrom} to ${bestTo}.`;

  const act = activity ? `activity is ${activity}` : "the activity forecast is missing";
  let advice: string;
  if (solidAllNight) {
    advice = `Solid cloud over ${place.name} all night. Do not pay for a tour ${index === 0 ? "tonight" : "that night"} unless the guide can say where the sky is clear.`;
  } else if (cloudMean === undefined) {
    const why = data.cloud ? "FMI's cloud forecast does not reach this night yet" : "the FMI forecast did not answer";
    advice = `Cloud cover is unknown ${index === 0 ? "tonight" : "that night"} because ${why}. ${act[0].toUpperCase()}${act.slice(1)} and it is dark from ${local(hours[0].at).hhmm} to ${local(hours[hours.length - 1].at + HOUR).hhmm}. Look at the sky before you decide.`;
  } else if (cloudMean <= 30) {
    advice =
      activity === "low"
        ? `Clear from ${bestFrom} to ${bestTo} but activity is low. Aurora may show faint and low in the north: worth a look from a dark spot, not worth an expensive tour.`
        : `Clear from ${bestFrom} to ${bestTo} and ${act}. Go north of the city lights.`;
  } else if (cloudMean <= 60) {
    advice = `Broken cloud (${cloudMean} %) from ${bestFrom} to ${bestTo} and ${act}. Gaps can open, and a tour that drives to clear sky helps on a night like this.`;
  } else {
    const clearest = Math.min(...allClouds);
    advice = `Mostly cloudy (${cloudMean} %) from ${bestFrom} to ${bestTo} and ${act}. The clearest hour of the night still has ${clearest} % cloud, so the chance from town is small.`;
  }
  if (brightMoon && !solidAllNight) advice += " A bright moon is up, so faint aurora will look weaker.";
  if (rough) advice = `Rough outlook only: ${advice}`;

  return {
    night,
    label,
    rough,
    roughNote: rough
      ? `Only a rough outlook exists this far ahead: one Kp number per day from NOAA's 27 day table${data.outlook?.issued ? `, issued ${data.outlook.issued}` : ""}. Treat it as a hint, not a forecast.`
      : undefined,
    chance,
    chanceLine,
    numbers: { kp, kpNeededOverhead: need, cloudPercent: cloudMean, moonLitPercent: moon.litPercent },
    activity: activity ? ACTIVITY_WORDS[activity] : undefined,
    bestHours: {
      from: bestFrom,
      to: bestTo,
      fromIso: new Date(best[0].at).toISOString(),
      toIso: new Date(best[best.length - 1].at + HOUR).toISOString(),
      timezone: TZ,
    },
    cloud:
      cloudMean === undefined
        ? undefined
        : {
            inBestHours: { meanPercent: cloudMean, minPercent: Math.min(...bestClouds), maxPercent: Math.max(...bestClouds), words: skyWords(cloudMean) },
            allDarkHours: allClouds.length ? { minPercent: Math.min(...allClouds), maxPercent: Math.max(...allClouds) } : undefined,
            ...(data.cloud ? src(data.cloud) : {}),
          },
    darkness: {
      darkFrom: local(hours[0].at).hhmm,
      darkTo: local(hours[hours.length - 1].at + HOUR).hhmm,
      darkHours: hours.length,
      rule: `dark means the sun is more than ${-DARK_SUN_DEGREES} degrees below the horizon`,
      moon: { ...moon, upInBestHours: moonUpInBest },
      source: "computed by Findland from the place and the date",
    },
    advice,
    kpSource: rough ? (data.outlook ? src(data.outlook) : undefined) : data.kp ? src(data.kp) : undefined,
  };
}

function buildNow(place: AuroraPlace, data: AuroraData, nowMs: number) {
  const sun = sunAltitude(nowMs, place);
  const dark = sun < DARK_SUN_DEGREES;
  const n = data.nowcast;
  const m = data.magnetic;
  const lines: string[] = [];
  if (n) {
    lines.push(
      `NOAA's model for ${local(Date.parse(n.forecastFor)).hhmm}: ${n.overhead} % chance of visible aurora over ${place.name}` +
        (n.north.km > 0 ? `, up to ${n.north.percent} % about ${n.north.km} km to the north.` : "."),
    );
  }
  const stations = (m?.stations ?? []).map((s) => {
    const level = s.r >= s.upper ? "high" : s.r >= s.lower ? "medium" : "low";
    const words =
      level === "high"
        ? "above FMI's upper limit: aurora is very likely if the sky is dark and clear"
        : level === "medium"
          ? "between FMI's two limits: aurora is possible, usually dim"
          : "below FMI's lower limit: little magnetic activity right now";
    return { ...s, level, words };
  });
  if (stations[0]) {
    const s = stations[0];
    lines.push(`Magnetic activity at ${s.station}, ${s.km} km away, at ${local(Date.parse(s.measuredAt)).hhmm}: R-index ${s.r}, ${s.words} (limits ${s.lower} and ${s.upper}).`);
  }
  if (!dark) lines.push(`It is not dark at ${place.name} right now (sun ${round1(sun)} degrees), so nothing can be seen yet.`);
  return {
    darkNow: dark,
    sunDegrees: round1(sun),
    nowcast: n ? { percentOverhead: n.overhead, bestToNorth: n.north.km > 0 ? n.north : undefined, observedAt: n.observedAt, forecastFor: n.forecastFor, ...src(n) } : undefined,
    magnetic: m ? { stations, note: "A nowcast: it tells what is happening now and does not forecast the night.", ...src(m) } : undefined,
    line: lines.join(" "),
  };
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** For each month: how many nights get dark, how long, and how many of them FMI's share would light up if every night were clear. */
export function buildSeason(place: AuroraPlace, nowMs: number) {
  const share = shareOfClearNights(place.lat);
  const start = local(nowMs);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = ((start.m - 1 + i) % 12) + 1;
    const y = start.y + Math.floor((start.m - 1 + i) / 12);
    const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let darkNights = 0;
    let darkHalfHours = 0;
    for (let d = 1; d <= daysIn; d++) {
      const noon = localNoon(y, m, d);
      let n = 0;
      for (let t = noon; t < noon + DAY; t += HOUR / 2) if (sunAltitude(t, place) < DARK_SUN_DEGREES) n++;
      if (n >= 4) darkNights++;
      darkHalfHours += n;
    }
    return {
      month: MONTH_NAMES[m - 1],
      year: y,
      darkNights,
      darkHoursPerNight: round1(darkHalfHours / 2 / daysIn),
      auroraNightsIfEveryNightWereClear: { from: Math.round(darkNights * share.low), to: Math.round(darkNights * share.high) },
      fmiBestMonth: BEST_MONTHS_FMI.has(m),
    };
  });
  return {
    line:
      `When to come: on a dark and cloudless night aurora is seen at ${place.name} on ${share.words}. ` +
      `${FMI_HOW_OFTEN.season} The nights are dark enough from late August to mid April.`,
    whatIsThin:
      "FMI publishes one share of nights for each area, not a count for each month. The monthly numbers are that share times the nights that get dark, " +
      "and they assume a clear sky every night, which never happens: cloud is the real limit, and we have no cited cloud number per month yet.",
    usualHours: FMI_HOW_OFTEN.hours,
    age: FMI_HOW_OFTEN.age,
    months,
    darkRule: `a night counts as dark when the sun is more than ${-DARK_SUN_DEGREES} degrees below the horizon for at least 2 hours, computed by Findland`,
    sources: [
      { about: "share of dark and clear nights with aurora, best months", url: FMI_HOW_OFTEN.url, publisher: FMI_HOW_OFTEN.publisher, readAt: FMI_HOW_OFTEN.readAt },
      { about: "the same in Finnish, with the hours of the night and the age of the statistics", url: FMI_HOW_OFTEN.urlFi, publisher: FMI_HOW_OFTEN.publisher, readAt: FMI_HOW_OFTEN.readAt },
    ],
  };
}

export type Missing = { source: string; effect: string };

export function missingOf(data: AuroraData): Missing[] {
  const out: Missing[] = [];
  if (!data.kp) out.push({ source: "NOAA 3 day Kp forecast", effect: data.outlook ? "activity comes from the rougher 27 day table" : "no activity forecast" });
  if (!data.outlook) out.push({ source: "NOAA 27 day outlook", effect: "no outlook beyond the 3 day forecast" });
  if (!data.cloud) out.push({ source: "FMI cloud forecast", effect: "cloud cover is unknown, so the chance counts activity and darkness only" });
  if (!data.nowcast) out.push({ source: "NOAA OVATION aurora model", effect: "no reading of the aurora right now" });
  if (!data.magnetic) out.push({ source: "FMI R-index", effect: "no reading of magnetic activity in Finland right now" });
  return out;
}

export function buildOutlook(place: AuroraPlace, data: AuroraData, nowMs: number, nights: number) {
  const l = local(nowMs);
  // Before 6 in the morning the night that began yesterday is still "tonight".
  const first = localNoon(l.y, l.m, l.d) - (l.hour < 6 ? DAY : 0);
  const list = Array.from({ length: nights }, (_, i) => buildNight(place, data, nowMs, first + i * DAY, i));
  const missing = missingOf(data);
  const sources = [data.kp, data.outlook, data.cloud, data.nowcast, data.magnetic].flatMap((s) => (s ? [src(s)] : []));
  return {
    place: place.name,
    lat: place.lat,
    lng: place.lng,
    asOf: new Date(nowMs).toISOString(),
    timezone: TZ,
    summary: `${place.name}, ${list[0].label}: ${list[0].advice}`,
    now: buildNow(place, data, nowMs),
    nights: list,
    threshold: thresholdFor(place),
    missing,
    missingLine: missing.length ? `Not available right now: ${missing.map((m) => `${m.source} (${m.effect})`).join("; ")}.` : undefined,
    sources,
    note:
      "A forecast, not a promise: aurora comes in bursts of 10 to 20 minutes and the cloud forecast is for the town itself. " +
      "Show the source link next to each number. Times are Finnish time.",
  };
}
