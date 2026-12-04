import { inflateRawSync } from "node:zlib";
import { addDays, finnish, weekdayOf } from "@/atlas/net";
import type { Source } from "@/live/net";

// Bus 8 of the Rovaniemi city buses (Linkkari): railway station to Napapiiri, which is Santa Claus Village.
// Read from the Waltti static timetable package for Rovaniemi (CC BY 4.0: credit Waltti, link the licence, say
// what was changed). Only the times of route 8 at its two ends are kept, the file is read again each 12 hours
// (Waltti refreshes it every night at 01:00). This is the timetable, not live positions.

export const BUS_SOURCE: Source = {
  key: "waltti-gtfs",
  url: "https://tvv.fra1.digitaloceanspaces.com/237.zip",
  ttl: 12 * 3600,
  cap: 12,
  ms: 15000,
};
export const WALTTI = { name: "Waltti static timetable for Rovaniemi (Linkkari), reduced to bus 8", url: "https://opendata.waltti.fi/docs#gtfs-static-packages", licence: "CC BY 4.0" };
const NEED = new Set(["trips.txt", "stop_times.txt", "stops.txt", "calendar.txt", "calendar_dates.txt", "feed_info.txt"]);
const MAX_UNPACKED = 12_000_000;

/** The text files of a zip, by name. Only the wanted ones are unpacked, and never more than 12 MB in all. */
export function unzip(buf: Buffer, want: Set<string> = NEED): Map<string, string> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70_000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, string>();
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("broken zip");
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    if (!want.has(name)) continue;
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(dataAt, dataAt + size);
    const body = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: MAX_UNPACKED }) : null;
    if (!body) throw new Error(`zip method ${method} not supported`);
    total += body.length;
    if (total > MAX_UNPACKED) throw new Error("zip too large");
    out.set(name, body.toString("utf8").replace(/^﻿/, ""));
  }
  return out;
}

/** Rows of a CSV file where every field may be quoted. */
export function csv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const head = rows.shift() ?? [];
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export type Bus8 = {
  feedVersion: string;
  services: { id: string; days: boolean[]; start: string; end: string }[];
  exceptions: { id: string; date: string; add: boolean }[];
  /** toVillage: leaves the railway station and reaches Santa Claus Village. Otherwise the other way round. */
  trips: { service: string; toVillage: boolean; rail: string; village: string }[];
};

export function parseBus8(body: Buffer): Bus8 {
  const files = unzip(body);
  const get = (n: string) => csv(files.get(n) ?? "");
  const stops = new Map(get("stops.txt").map((s) => [s.stop_id, s.stop_name]));
  const trips = get("trips.txt").filter((t) => t.route_id === "8");
  if (trips.length === 0) throw new Error("bus 8 is not in the timetable");
  const byTrip = new Map(trips.map((t) => [t.trip_id, t]));
  const ends = new Map<string, { first: { name: string; time: string; seq: number }; last: { name: string; time: string; seq: number } }>();
  for (const r of get("stop_times.txt")) {
    if (!byTrip.has(r.trip_id)) continue;
    const seq = Number(r.stop_sequence);
    const e = { name: stops.get(r.stop_id) ?? "", time: r.departure_time || r.arrival_time, seq };
    const cur = ends.get(r.trip_id);
    if (!cur) ends.set(r.trip_id, { first: e, last: e });
    else {
      if (seq < cur.first.seq) cur.first = e;
      if (seq > cur.last.seq) cur.last = e;
    }
  }
  const out: Bus8["trips"] = [];
  for (const [id, t] of byTrip) {
    const e = ends.get(id);
    if (!e) continue;
    const toVillage = /^Rautatieasema/.test(e.first.name) && /^Napapiiri/.test(e.last.name);
    const toTown = /^Napapiiri/.test(e.first.name) && /^Rautatieasema/.test(e.last.name);
    if (!toVillage && !toTown) continue;
    out.push({ service: t.service_id, toVillage, rail: toVillage ? e.first.time : e.last.time, village: toVillage ? e.last.time : e.first.time });
  }
  const used = new Set(out.map((t) => t.service));
  return {
    feedVersion: get("feed_info.txt")[0]?.feed_version ?? "",
    services: get("calendar.txt")
      .filter((c) => used.has(c.service_id))
      .map((c) => ({ id: c.service_id, days: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map((d) => c[d] === "1"), start: c.start_date, end: c.end_date })),
    exceptions: get("calendar_dates.txt")
      .filter((c) => used.has(c.service_id))
      .map((c) => ({ id: c.service_id, date: c.date, add: c.exception_type === "1" })),
    trips: out,
  };
}

const DAY_INDEX: Record<string, number> = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

function running(bus: Bus8, date: string): Set<string> {
  const ymd = date.replace(/-/g, "");
  const day = DAY_INDEX[weekdayOf(date)];
  const on = new Set(bus.services.filter((s) => s.days[day] && s.start <= ymd && ymd <= s.end).map((s) => s.id));
  for (const e of bus.exceptions) if (e.date === ymd) e.add ? on.add(e.id) : on.delete(e.id);
  return on;
}

export type NextBuses = {
  toVillage: string[];
  toTown: string[];
  minutesToVillage: number | null;
  /** the day the times are for: today, or the first later day when no bus is left today */
  date: string;
  today: boolean;
};

export function nextBuses(bus: Bus8, nowMs: number, count = 3): NextBuses | null {
  const now = finnish(nowMs);
  for (let i = 0; i < 4; i++) {
    const date = addDays(now.date, i);
    const on = running(bus, date);
    const after = (toVillage: boolean) =>
      bus.trips
        .filter((t) => on.has(t.service) && t.toVillage === toVillage)
        .map((t) => ({ time: toVillage ? t.rail : t.village, mins: minutes(toVillage ? t.rail : t.village) }))
        .filter((t) => i > 0 || t.mins >= minutes(now.time))
        .sort((a, b) => a.mins - b.mins)
        .slice(0, count)
        .map((t) => t.time.slice(0, 5));
    const toVillage = after(true);
    const toTown = after(false);
    if (toVillage.length === 0 && toTown.length === 0) continue;
    const sample = bus.trips.find((t) => on.has(t.service) && t.toVillage);
    return { toVillage, toTown, minutesToVillage: sample ? minutes(sample.village) - minutes(sample.rail) : null, date, today: i === 0 };
  }
  return null;
}

export function busLine(n: NextBuses | null): string {
  if (!n) return "No bus 8 run is in the timetable for the next four days.";
  const day = n.today ? "next" : `no more today, ${n.date}`;
  const trip = n.minutesToVillage ? ` The ride takes about ${n.minutesToVillage} minutes.` : "";
  return (
    `Bus 8 to Santa Claus Village (stop Napapiiri), from the railway station, ${day}: ${n.toVillage.join(", ") || "none"}. ` +
    `Back from Santa Claus Village to the railway station, ${day}: ${n.toTown.join(", ") || "none"}.${trip} ` +
    "This is the timetable, not live positions. No city bus stops at the airport: for the airport see get_there."
  );
}
