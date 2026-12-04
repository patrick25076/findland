import osmFile from "../../data/osm/rovaniemi-osm-2026-12-03.json";
import { km } from "@/aurora/sources";
import { weekdayOf } from "@/atlas/net";

// Opening hours from the data Findland holds: the opening_hours tag of OpenStreetMap (our file of
// 3 December 2026) and the hours a Wikivoyage listing writes. Both are read by one small reader that knows
// days, times, "closed", months and seasons. Text it cannot read gives null: the plan then says
// "hours not checked" and never guesses.

const DAYS = ["mo", "tu", "we", "th", "fr", "sa", "su"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY_WORD = "mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|mon|tues?|wed|thurs?|thu|fri|sat|sun|mo|tu|we|th|fr|sa|su|m|w|f";
const dayIndex = (w: string) => (w === "m" ? 0 : w === "w" ? 2 : w === "f" ? 4 : DAYS.indexOf(w.slice(0, 2)));

export type DayHours =
  | { state: "open"; spans: [number, number][] }
  | { state: "open, times not stated" }
  | { state: "closed"; why: string };

const span = (from: number, to: number) => {
  const out: number[] = [];
  for (let i = from; ; i = (i + 1) % 7) {
    out.push(i);
    if (i === to) break;
  }
  return out;
};

/** What the hours text says for one date. Null when the text does not say, or we cannot read it. */
export function hoursOn(text: string | undefined, date: string): DayHours | null {
  if (!text) return null;
  const day = DAYS.indexOf(weekdayOf(date).slice(0, 2).toLowerCase());
  const month = Number(date.slice(5, 7)) - 1;
  const clean = text
    .toLowerCase()
    .replace(/[–—−]/g, "-")
    .replace(/\([^)]*\)/g, " ")
    .replace(/24\s*\/\s*7/g, "daily 00:00-24:00")
    .replace(/24 ?hr?s?( daily)?/g, "daily 00:00-24:00")
    .replace(/\bnoon\b/g, "12:00")
    .replace(/\bmidnight\b/g, "24:00");
  if (/\bweek\b|easter|sunrise|sunset|by appointment|"/.test(clean)) return null;
  let spans: [number, number][] = [];
  let closed = false;
  let openNoTimes = false;
  let outOfSeason = false;
  let matched = false;
  for (const rule of clean.split(";")) {
    // A rule for some months only: "nov-mar: ...", "jun-aug", "in summer: ...".
    let body = rule;
    let inSeason = true;
    const months = rule.match(new RegExp(`\\b(${MONTHS.join("|")})[a-z]*\\.?\\s*-\\s*(${MONTHS.join("|")})[a-z]*\\.?\\s*:?`));
    const hasSummer = /summer/.test(rule);
    const hasWinter = /winter/.test(rule);
    if (hasSummer && hasWinter) return null;
    if (months) {
      const from = MONTHS.indexOf(months[1]);
      const to = MONTHS.indexOf(months[2]);
      inSeason = from <= to ? month >= from && month <= to : month >= from || month <= to;
      body = rule.replace(months[0], " ");
    } else if (hasSummer) inSeason = month >= 5 && month <= 7;
    else if (hasWinter) inSeason = month >= 10 || month <= 3;
    const scoped = Boolean(months) || hasSummer || hasWinter;
    if (!inSeason) {
      outOfSeason = true;
      continue;
    }
    let cur: number[] = [];
    let fresh = true;
    let any = false;
    const token = new RegExp(`\\b(daily|every day|all year|year-round)\\b|\\b(${DAY_WORD})\\b\\.?(?:\\s*-\\s*(${DAY_WORD})\\b)?|(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?\\s*-\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?|\\b(closed|off)\\b`, "g");
    for (const m of body.matchAll(token)) {
      any = true;
      if (m[1]) {
        if (!fresh) cur = [];
        cur = span(0, 6);
        fresh = true;
      } else if (m[2]) {
        if (!fresh) cur = [];
        fresh = true;
        const from = dayIndex(m[2]);
        cur.push(...span(from, m[3] ? dayIndex(m[3]) : from));
      } else if (m[10]) {
        if (cur.length === 0 || cur.includes(day)) closed = true;
        fresh = false;
      } else if (m[4]) {
        const hour = (h: string, ap?: string) => (ap === "pm" && Number(h) < 12 ? Number(h) + 12 : ap === "am" && Number(h) === 12 ? 0 : Number(h));
        const from = hour(m[4], m[6] ?? (m[9] === "pm" && Number(m[4]) < Number(m[7]) ? "pm" : undefined)) * 60 + Number(m[5] ?? 0);
        let to = hour(m[7], m[9]) * 60 + Number(m[8] ?? 0);
        if (hour(m[4]) > 24 || hour(m[7]) > 24) return null;
        if (to <= from) to += 24 * 60;
        if (cur.length === 0 || cur.includes(day)) spans.push([from, to]);
        matched = true;
        fresh = false;
      }
    }
    if (any && fresh && cur.includes(day)) openNoTimes = true;
    if (!any && scoped) openNoTimes = true;
    if (any) matched = true;
  }
  if (closed && spans.length === 0) return { state: "closed", why: `closed on ${weekdayOf(date)}s` };
  if (spans.length > 0) {
    spans = spans.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const s of spans) {
      const last = merged.at(-1);
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
      else merged.push([...s]);
    }
    return { state: "open", spans: merged };
  }
  if (openNoTimes) return { state: "open, times not stated" };
  if (matched) return { state: "closed", why: `the hours given do not include ${weekdayOf(date)}s` };
  if (outOfSeason) return { state: "closed", why: "the hours given are for another season" };
  return null;
}

const hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const spansText = (spans: [number, number][]) => spans.map(([a, b]) => (a === 0 && b >= 1440 ? "all day" : `${hhmm(a)} to ${hhmm(b)}`)).join(" and ");

/** The first time between from and to at which the place stays open for the minutes asked. Null when there is none. */
export function firstOpen(h: DayHours, from: number, to: number, minutes: number): number | null {
  if (h.state !== "open") return null;
  for (const [a, b] of h.spans) {
    const start = Math.max(a, from);
    if (start <= to && start + minutes <= b) return start;
  }
  return null;
}

type Osm = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
const OSM = osmFile as unknown as { osm3s?: { timestamp_osm_base?: string }; elements: Osm[] };
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const GENERIC = /^(restaurant|ravintola|lappish|cafe|kahvila|rovaniemi|bar|kitchen|and|the)$/;
const keyWords = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter((w) => w.length > 2 && !GENERIC.test(w));

export const OSM_SOURCE = {
  source: "OpenStreetMap contributors",
  licence: "ODbL 1.0",
  licenceUrl: "https://www.openstreetmap.org/copyright",
  readAt: OSM.osm3s?.timestamp_osm_base ?? "2026-12-03T11:42:47Z",
};

const FOOD = /^(restaurant|cafe|fast_food|pub|bar|food_court)$/;
const sameKind = (kind: string, tags: Record<string, string>) =>
  kind === "eat" || kind === "drink" ? FOOD.test(tags.amenity ?? "") : !FOOD.test(tags.amenity ?? "") && tags.tourism !== "hotel" && !tags.shop && Boolean(tags.tourism || tags.leisure || tags.amenity);

/** The opening_hours of the same place in our OpenStreetMap file: the same kind of place, the same name (or its main word), within 400 metres. */
export function osmHours(name: string, at: { lat?: number; lng?: number; kind: string }): { text: string; sourceUrl: string; name: string } | null {
  if (at.lat === undefined || at.lng === undefined) return null;
  const words = keyWords(name);
  let best: { text: string; sourceUrl: string; name: string; d: number } | null = null;
  for (const e of OSM.elements) {
    const oh = e.tags?.opening_hours;
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    if (!oh || !e.tags?.name || lat === undefined || lon === undefined || !sameKind(at.kind, e.tags)) continue;
    const d = km({ lat: at.lat, lng: at.lng }, { lat, lng: lon });
    if (d > 0.4) continue;
    const theirs = keyWords(e.tags.name);
    const same = plain(e.tags.name) === plain(name) || (words.length > 0 && theirs.length > 0 && (words.every((w) => theirs.includes(w)) || theirs.every((w) => words.includes(w))));
    if (same && (!best || d < best.d)) best = { text: oh, sourceUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`, name: e.tags.name, d };
  }
  return best ? { text: best.text, sourceUrl: best.sourceUrl, name: best.name } : null;
}

export type HoursSource = { source: string; says: string; sourceUrl: string; readAt?: string };
export type PlaceHours = { hours: DayHours | null; sources: HoursSource[]; disagree: boolean };

/**
 * The hours of one place on one day from every source we hold. Where two sources both give times, only the
 * hours both agree on count as open, and a day either one calls closed counts as closed.
 */
export function placeHours(place: { name: string; kind: string; hours?: string; lat?: number; lng?: number }, date: string, guide: { source: string; sourceUrl: string; readAt?: string }): PlaceHours {
  const osm = osmHours(place.name, place);
  const read: { h: DayHours; from: string }[] = [];
  const sources: HoursSource[] = [];
  const g = hoursOn(place.hours, date);
  if (place.hours) sources.push({ source: guide.source, says: place.hours, sourceUrl: guide.sourceUrl, readAt: guide.readAt });
  if (g) read.push({ h: g, from: "the guide" });
  const o = osm ? hoursOn(osm.text, date) : null;
  if (osm) sources.push({ source: `${OSM_SOURCE.source} (${OSM_SOURCE.licence})`, says: osm.text, sourceUrl: osm.sourceUrl, readAt: OSM_SOURCE.readAt });
  if (o) read.push({ h: o, from: "OpenStreetMap" });
  if (read.length === 0) return { hours: null, sources, disagree: false };
  if (read.length === 1) return { hours: read[0].h, sources, disagree: false };
  const [a, b] = read;
  const shut = read.find((r) => r.h.state === "closed");
  if (shut) return { hours: { state: "closed", why: `${shut.from}: ${(shut.h as { why: string }).why}` }, sources, disagree: a.h.state !== b.h.state };
  if (a.h.state === "open" && b.h.state === "open") {
    const both: [number, number][] = [];
    for (const x of a.h.spans) for (const y of b.h.spans) if (Math.max(x[0], y[0]) < Math.min(x[1], y[1])) both.push([Math.max(x[0], y[0]), Math.min(x[1], y[1])]);
    const disagree = spansText(a.h.spans) !== spansText(b.h.spans);
    return both.length > 0 ? { hours: { state: "open", spans: both }, sources, disagree } : { hours: { state: "closed", why: "the two sources give hours that do not overlap" }, sources, disagree: true };
  }
  return { hours: a.h.state === "open" ? a.h : b.h, sources, disagree: false };
}
