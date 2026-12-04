import { createHash, timingSafeEqual } from "node:crypto";
import { Redis } from "@upstash/redis";
import { redisEnv } from "@/store/redis-client";
import { ADDRESS_PEOPLE, PROXY_PEOPLE, TOOL_PER_DAY, toolDayMessage } from "@/safety/spend";

// LIMITS on /api/mcp, counted in the shared Upstash store (keys findland:limit:*).
// The numbers are high on purpose (the owner's decision, 4 December): they stop a very aggressive script and
// must never slow a real person, a whole train on one wifi or the team testing hard.
// Per caller: 120 tool calls a minute and 60 request_booking a day. The caller is a hash of the IP and the
// client name. The raw IP is never stored or logged.
// Store down or slow: a read goes through (fail open, it costs nothing); a booking request is held (fail closed),
// since its daily cap cannot be counted (owner's decision, 5 December).

export const PER_MINUTE = 120;
export const BOOKINGS_PER_DAY = 60;
// Our own public server (mcp.findland.app) sends everybody's calls from one address. It gets a wider shared
// budget, and each of its users is counted alone when it passes their id on in the x-findland-caller header.
export const PROXY_PER_MINUTE = 3000;
export const PROXY_BOOKINGS_PER_DAY = 5000;
// sec1: one address, whatever client name it sends, gets this many calls a minute. Wide on purpose: a train
// or a hotel shares one address between many people.
export const ADDRESS_PER_MINUTE = 1500;
const STORE_WAIT_MS = 1500;
export const STORE_DOWN =
  "Our limit counter did not answer, so this booking request is held. Try again in a minute. The other tools still work.";

export type Counter = { incr(key: string, seconds: number): Promise<number> };
export type Caller = { id: string; proxy: boolean; forwarded?: string; address?: string };
export type Limited = { limited: true; message: string; retryAfterSeconds: number };

/** Who is calling, as a hash. Vercel sets x-forwarded-for itself, so the first address is the real one. */
export function callerOf(headers: Headers): Caller {
  const ip = headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const client = (headers.get("user-agent") ?? "").slice(0, 80);
  const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 20);
  // sec1: the client name alone can be typed by anyone. When MCP_PROXY_KEY is set, only a caller that also sends
  // it in x-findland-proxy-key is our public server. Without the variable the name is still believed, and the
  // counts per address below keep the wide budget from multiplying.
  const proxy = client.startsWith("findland-mcp/") && proxyKeyOk(headers.get("x-findland-proxy-key"));
  const passed = headers.get("x-findland-caller")?.trim();
  const forwarded = proxy && passed && /^[A-Za-z0-9_.:-]{6,80}$/.test(passed) ? hash(`${ip}|${client}|${passed}`) : undefined;
  return { id: hash(`${ip}|${client}`), proxy, forwarded, address: hash(`address|${ip}`) };
}

function proxyKeyOk(given: string | null, env: Record<string, string | undefined> = process.env): boolean {
  const want = env.MCP_PROXY_KEY?.trim();
  if (!want) return true;
  const sha = (t: string) => createHash("sha256").update(t).digest();
  return Boolean(given) && timingSafeEqual(sha(given!.trim()), sha(want));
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
    // A card waiting on an answer asks get_booking or get_availability every few seconds: those reads count only in
    // the public server's wide budget, so one waiting booking cannot use up a person's minute.
    const poll = tool === "get_booking" || tool === "get_availability";
    if (person && !poll) add(`m:${person}:${minute}`, 120, PER_MINUTE, tooFast);
    // sec1: counted on the address alone, so a new client name does not start a new budget.
    const address = caller.address ?? caller.id;
    add(`${caller.proxy ? "pm" : "am"}:${address}:${minute}`, 120, caller.proxy ? PROXY_PER_MINUTE : ADDRESS_PER_MINUTE, tooFast);
    // sec1: tools that cost money or another site's patience have a count per person and day (src/safety/spend.ts).
    const perDay = TOOL_PER_DAY[tool];
    if (perDay) {
      const hit: Limited = { limited: true, retryAfterSeconds: secondsToMidnight(now), message: toolDayMessage(tool, perDay) };
      if (person) add(`t:${tool}:${person}:${day}`, 2 * 86400, perDay, hit);
      // A new client name is a new "person", so the address has its own count: 15 people's worth.
      if (!caller.proxy) add(`ta:${tool}:${address}:${day}`, 2 * 86400, perDay * ADDRESS_PEOPLE, hit);
      if (!person) add(`pt:${tool}:${address}:${day}`, 2 * 86400, perDay * PROXY_PEOPLE, hit);
    }
    if (write && person) add(`d:${person}:${day}`, 2 * 86400, BOOKINGS_PER_DAY, tooMany);
    if (write && caller.proxy) add(`pd:${address}:${day}`, 2 * 86400, PROXY_BOOKINGS_PER_DAY, tooMany);
    if (write && !caller.proxy) add(`da:${address}:${day}`, 2 * 86400, BOOKINGS_PER_DAY * ADDRESS_PEOPLE, tooMany);
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer in ${STORE_WAIT_MS}ms`)), STORE_WAIT_MS).unref?.());
    const hits = await Promise.race([Promise.all(checks), timeout]);
    const hit = hits.find((h) => h !== null) ?? null;
    if (hit) console.log(`limit ${tool} caller ${(person ?? caller.id).slice(0, 8)} refused`);
    return hit;
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    if (write) {
      console.log(`limit store error on ${tool}: ${why}. held (fail closed)`);
      return { limited: true, retryAfterSeconds: 60, message: STORE_DOWN };
    }
    console.log(`limit store error on ${tool}: ${why}. let through (fail open)`);
    return null;
  }
}
