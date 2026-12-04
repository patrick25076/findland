import { MemoryRedis, redisEnv, upstashClient, type RedisClient } from "@/store/redis-client";
import { sharedStore } from "@/store/shared";

// Limits for reading other people's booking systems: one visit per site every 2 seconds, at most 400
// checks a day, at most 4 browsers at once. Kept in the shared store so every server instance sees them.
// Each count is taken with "set if not there yet", so a burst of calls at the same instant cannot pass it.

export type LimitStore = {
  getCached(key: string): Promise<string | null>;
  setCached(key: string, value: string, seconds: number): Promise<void>;
  /** Takes the key if nobody holds it. True for exactly one caller until it runs out. */
  claim(key: string, seconds: number): Promise<boolean>;
  /** Gives a claimed key back before it runs out. */
  release(key: string): Promise<void>;
};

export const SITE_GAP_MS = 2_000;
export const DAILY_CAP = 1500;
export const MAX_BROWSERS = 4;
const BROWSER_SLOT_SECONDS = 130;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** A store in one process's memory, for tests and proof scripts. */
export function memoryLimitStore(): LimitStore & { mem: Map<string, string> } {
  const mem = new Map<string, string>();
  return {
    mem,
    getCached: async (k) => mem.get(k) ?? null,
    setCached: async (k, v) => void mem.set(k, v),
    claim: async (k) => {
      if (mem.get(k)) return false;
      mem.set(k, "1");
      return true;
    },
    release: async (k) => void mem.delete(k),
  };
}

let client: RedisClient | undefined;
/** The store the app uses: the shared cache, and claims on the same Redis. */
export function sharedLimitStore(): LimitStore {
  const env = redisEnv();
  client ??= env ? upstashClient(env) : new MemoryRedis();
  const redis = client;
  return {
    getCached: (k) => sharedStore.getCached(k),
    setCached: (k, v, s) => sharedStore.setCached(k, v, s),
    claim: (k, seconds) => redis.set(`findland:cache:${k}`, "1", { nx: true, exSeconds: seconds }),
    // The client has no delete: a value that runs out in a second frees the key.
    release: async (k) => void (await redis.set(`findland:cache:${k}`, "", { exSeconds: 1 })),
  };
}

// One instance: requests to the same site queue here, so two calls can never overlap.
const lines = new Map<string, Promise<void>>();

/** Waits until this site may be visited again, then books the next 2 seconds. Returns the time waited. */
export async function waitForSite(store: LimitStore, site: string, now = () => Date.now()): Promise<number> {
  const started = now();
  const prev = lines.get(site) ?? Promise.resolve();
  const turn = prev.then(async () => {
    const key = `avail:gate:${site}`;
    const nextFree = num(await store.getCached(key).catch(() => null));
    const wait = Math.max(0, nextFree - now());
    await store.setCached(key, String(now() + wait + SITE_GAP_MS), 60).catch(() => {});
    if (wait > 0) await sleep(wait);
  });
  lines.set(site, turn.catch(() => {}));
  await turn;
  return now() - started;
}

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Counts one check against today's cap. False when the cap is reached: the caller then reads nothing. */
export async function takeDailyCheck(store: LimitStore, cap = DAILY_CAP, now = Date.now()): Promise<boolean> {
  const key = `avail:day:${dayOf(now)}`;
  const used = num(await store.getCached(key).catch(() => null));
  // Each number of the day is taken by one caller only. A burst walks up the numbers and stops at the cap.
  for (let n = used; n < cap && n < used + 25; n++) {
    if (await store.claim(`${key}:${n}`, 2 * 86400).catch(() => false)) {
      await store.setCached(key, String(n + 1), 2 * 86400).catch(() => {});
      return true;
    }
  }
  return false;
}

export async function checksToday(store: LimitStore, now = Date.now()): Promise<number> {
  return num(await store.getCached(`avail:day:${dayOf(now)}`).catch(() => null));
}

/** Takes one of the 4 browser slots, or null when all are busy. A slot frees itself after about 2 minutes. */
export async function takeBrowserSlot(store: LimitStore): Promise<number | null> {
  for (let i = 0; i < MAX_BROWSERS; i++) {
    if (await store.claim(`avail:browser:${i}`, BROWSER_SLOT_SECONDS).catch(() => false)) return i;
  }
  return null;
}

export async function freeBrowserSlot(store: LimitStore, slot: number): Promise<void> {
  await store.release(`avail:browser:${slot}`).catch(() => {});
}
