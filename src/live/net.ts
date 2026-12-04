import { cached, finnish, type Read } from "@/atlas/net";
import { defaultCounter } from "@/safe/limits";

// One way out to the network for src/live: an honest User-Agent, a timeout, one log line per call,
// a cache that keeps the time of the real read, and a daily cap counted before a read leaves.
// A source that fails is left alone for a minute (see cached) and the caller says which source was down.

export const UA = "findland.app/0.1 (https://findland.app; travel connector for Rovaniemi)";

export type Source = {
  /** short id, used in the cache key, the log line and the daily counter */
  key: string;
  url: string;
  /** how long one read is kept, seconds */
  ttl: number;
  /** most real reads a day for the whole site */
  cap: number;
  /** timeout of one read, milliseconds */
  ms?: number;
  headers?: Record<string, string>;
};

export async function fetchText(source: Source): Promise<string> {
  return (await fetchBody(source)).toString("utf8");
}

/** The body of one read, never more than 12 MB. */
export async function fetchBody(source: Source): Promise<Buffer> {
  const started = Date.now();
  try {
    const res = await fetch(source.url, {
      headers: { "User-Agent": UA, "Digitraffic-User": "Findland/findland.app 0.1", ...source.headers },
      signal: AbortSignal.timeout(source.ms ?? 6000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > 12_000_000) throw new Error("answer too large");
    console.log(`live ${source.key} ${Date.now() - started}ms ok`);
    return body;
  } catch (e) {
    console.log(`live ${source.key} ${Date.now() - started}ms error ${(e as Error).message}`);
    throw e;
  }
}

/** The parsed answer of a source, from the cache when it is young enough, else one counted read. Null when it cannot be had. */
export async function readLive<T>(source: Source, parse: (text: string) => T): Promise<Read<T> | null>;
export async function readLive<T>(source: Source, parse: (body: Buffer) => T, binary: true): Promise<Read<T> | null>;
export async function readLive<T>(source: Source, parse: (body: never) => T, binary?: boolean): Promise<Read<T> | null> {
  return cached<T>(`live:${source.key}`, source.ttl, async () => {
    const day = finnish(Date.now()).date;
    const used = await defaultCounter().incr(`findland:live:${source.key}:${day}`, 2 * 86_400).catch(() => source.cap + 1);
    if (used > source.cap) {
      console.log(`live ${source.key} not read: daily cap of ${source.cap} reached`);
      throw new Error("daily cap");
    }
    return binary ? (parse as (b: Buffer) => T)(await fetchBody(source)) : (parse as (t: string) => T)(await fetchText(source));
  });
}

export const clockOf = (iso: string | number): string | null => {
  const ms = typeof iso === "number" ? iso : Date.parse(iso);
  return Number.isFinite(ms) ? finnish(ms).time : null;
};
