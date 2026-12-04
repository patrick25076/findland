import { readFile } from "node:fs/promises";
import path from "node:path";
import { sharedStore } from "@/store/shared";

// One way out to the network for everything in src/atlas: an honest User-Agent, a timeout, one log line
// per call, and a cache in the shared store that keeps the time of the real read.
// ATLAS_FAKE=1 answers from the recorded files in src/atlas/fixtures, for work without a network.

export const UA = "findland.app/0.1 (https://findland.app; travel connector for Rovaniemi)";

export const fake = () => process.env.ATLAS_FAKE === "1";

export async function fixture(name: string): Promise<string> {
  return readFile(path.join(process.cwd(), "src", "atlas", "fixtures", name), "utf8");
}

export async function getText(
  service: string,
  what: string,
  url: string,
  opts: { ms?: number; headers?: Record<string, string>; fixture?: string } = {},
): Promise<string> {
  const started = Date.now();
  try {
    if (fake()) {
      if (!opts.fixture) throw new Error("no fixture");
      return await fixture(opts.fixture);
    }
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json", ...opts.headers },
      signal: AbortSignal.timeout(opts.ms ?? 8000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    console.log(`${service} ${what} ${Date.now() - started}ms ok`);
    return text;
  } catch (e) {
    console.log(`${service} ${what} ${Date.now() - started}ms error ${(e as Error).message}`);
    throw e;
  }
}

export type Read<T> = { value: T; readAt: string };

/** The stored answer when it is young enough, else a fresh read. A source that fails is left alone for a minute. */
export async function cached<T>(key: string, seconds: number, fetcher: () => Promise<T>): Promise<Read<T> | null> {
  const k = `atlas:${key}`;
  try {
    const hit = await sharedStore.getCached(k);
    if (hit) return JSON.parse(hit) as Read<T>;
    if (await sharedStore.getCached(`${k}:down`)) return null;
  } catch (e) {
    console.log(`atlas cache read ${key} error ${(e as Error).message}`);
  }
  try {
    const fresh: Read<T> = { value: await fetcher(), readAt: new Date().toISOString() };
    await sharedStore.setCached(k, JSON.stringify(fresh), seconds).catch(() => {});
    return fresh;
  } catch {
    await sharedStore.setCached(`${k}:down`, "1", 60).catch(() => {});
    return null;
  }
}

const FI_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" });
const FI_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** A moment as the date and the clock time in Finland. */
export function finnish(ms: number): { date: string; time: string } {
  return { date: FI_DATE.format(ms), time: FI_TIME.format(ms) };
}

export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
