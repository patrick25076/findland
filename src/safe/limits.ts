import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { redisEnv } from "@/store/redis-client";

// LIMITS on /api/mcp, counted in the shared Upstash store (keys findland:limit:*).
// Per caller: 30 tool calls a minute and 10 request_booking a day. The caller is a hash of the IP and the
// client name. The raw IP is never stored or logged.
// Store down or slow: reads go through (fail open), request_booking is refused (fail closed).

export const PER_MINUTE = 30;
export const BOOKINGS_PER_DAY = 10;
// Our own public server (mcp.findland.app) sends everybody's calls from one address. It gets a wider shared
// budget, and each of its users is counted alone when it passes their id on in the x-findland-caller header.
export const PROXY_PER_MINUTE = 600;
export const PROXY_BOOKINGS_PER_DAY = 300;
const STORE_WAIT_MS = 1500;

export type Counter = { incr(key: string, seconds: number): Promise<number> };
export type Caller = { id: string; proxy: boolean; forwarded?: string };
export type Limited = { limited: true; message: string; retryAfterSeconds: number };

/** Who is calling, as a hash. Vercel sets x-forwarded-for itself, so the first address is the real one. */
export function callerOf(headers: Headers): Caller {
  const ip = headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const client = (headers.get("user-agent") ?? "").slice(0, 80);
  const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 20);
  const proxy = client.startsWith("findland-mcp/");
  const passed = headers.get("x-findland-caller")?.trim();
  const forwarded = proxy && passed && /^[A-Za-z0-9_.:-]{6,80}$/.test(passed) ? hash(`${ip}|${client}|${passed}`) : undefined;
  return { id: hash(`${ip}|${client}`), proxy, forwarded };
}

function memoryCounter(): Counter {
  const kept = new Map<string, { n: number; until: number }>();
  return {
    async incr(key, seconds) {
      const now = Date.now();
      if (kept.size > 5000) for (const [k, v] of kept) if (v.until < now) kept.delete(k);
      const at = kept.get(key);
      const next = at && at.until > now ? { n: at.n + 1, until: at.until } : { n: 1, until: now + seconds * 1000 };
      kept.set(key, next);
      return next.n;
    },
  };
}

function upstashCounter(env: { url: string; token: string }): Counter {
  const r = new Redis({ url: env.url, token: env.token, signal: () => AbortSignal.timeout(STORE_WAIT_MS) });
  return {
    async incr(key, seconds) {
      const n = await r.incr(key);
      if (n === 1) await r.expire(key, seconds);
      return n;
    },
  };
}

const g = globalThis as typeof globalThis & { __findlandLimits?: Counter };
export function defaultCounter(): Counter {
  const env = redisEnv();
  return (g.__findlandLimits ??= env ? upstashCounter(env) : memoryCounter());
}

const helsinkiDay = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(now);

function secondsToMidnight(now: Date): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(now)
    .split(":")
    .map(Number);
  return Math.max(60, (24 - h) * 3600 - m * 60);
}

async function over(counter: Counter, key: string, seconds: number, max: number): Promise<boolean> {
  return (await counter.incr(`findland:limit:${key}`, seconds)) > max;
}

/**
 * Counts this call. Returns what to tell the caller when a limit is hit, or null when the call may run.
 * A refused call is counted too, so hammering does not open the door sooner.
 */
export async function checkLimit(caller: Caller | undefined, tool: string, counter: Counter = defaultCounter(), now = new Date()): Promise<Limited | null> {
  if (!caller) return null;
  const write = tool === "request_booking";
  const minute = Math.floor(now.getTime() / 60_000);
  const day = helsinkiDay(now);
  const tooFast: Limited = {
    limited: true,
    retryAfterSeconds: 60 - now.getUTCSeconds(),
    message: `Too many requests: this connector takes ${PER_MINUTE} tool calls a minute from one user. Wait a minute, then call again. Nothing is wrong with the request itself.`,
  };
  const tooMany: Limited = {
    limited: true,
    retryAfterSeconds: secondsToMidnight(now),
    message:
      `Daily limit reached: this connector gives ${BOOKINGS_PER_DAY} booking plans a day to one user, and the count starts again at midnight Finnish time. ` +
      "Searching and reading still work: get_door shows how each business takes bookings and its booking link.",
  };
  try {
    // One id per person: the id our public server passed on, or the caller itself.
    const person = caller.forwarded ?? (caller.proxy ? undefined : caller.id);
    const checks: Promise<Limited | null>[] = [];
    const add = (key: string, seconds: number, max: number, hit: Limited) => checks.push(over(counter, key, seconds, max).then((o) => (o ? hit : null)));
    if (person) add(`m:${person}:${minute}`, 120, PER_MINUTE, tooFast);
    if (caller.proxy) add(`pm:${caller.id}:${minute}`, 120, PROXY_PER_MINUTE, tooFast);
    if (write && person) add(`d:${person}:${day}`, 2 * 86400, BOOKINGS_PER_DAY, tooMany);
    if (write && caller.proxy) add(`pd:${caller.id}:${day}`, 2 * 86400, PROXY_BOOKINGS_PER_DAY, tooMany);
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer in ${STORE_WAIT_MS}ms`)), STORE_WAIT_MS).unref?.());
    const hits = await Promise.race([Promise.all(checks), timeout]);
    const hit = hits.find((h) => h !== null) ?? null;
    if (hit) console.log(`limit ${tool} caller ${(person ?? caller.id).slice(0, 8)} refused`);
    return hit;
  } catch (e) {
    console.log(`limit store error on ${tool}: ${e instanceof Error ? e.message : String(e)}. ${write ? "refused (fail closed)" : "let through (fail open)"}`);
    if (!write) return null;
    return {
      limited: true,
      retryAfterSeconds: 60,
      message: "Booking plans are paused for a moment: our counter cannot be reached, so we do not take new requests. Try again in a minute. Searching and reading still work.",
    };
  }
}
