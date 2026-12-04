// Limits for reading other people's booking systems: one request per site every 2 seconds, at most 400
// checks a day, at most 4 browsers at once. Kept in the shared store so every server instance sees them.

export type LimitStore = {
  getCached(key: string): Promise<string | null>;
  setCached(key: string, value: string, seconds: number): Promise<void>;
};

export const SITE_GAP_MS = 2_000;
export const DAILY_CAP = 400;
export const MAX_BROWSERS = 4;
const BROWSER_SLOT_SECONDS = 120;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// One instance: requests to the same site queue here, so two calls can never overlap.
const lines = new Map<string, Promise<void>>();

/** Waits until this site may be called again, then books the next 2 seconds. Returns the time waited. */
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

const dayKey = (now: number) => `avail:day:${new Date(now).toISOString().slice(0, 10)}`;

/** Counts one check against today's cap. False when the cap is reached: the caller then reads nothing. */
export async function takeDailyCheck(store: LimitStore, cap = DAILY_CAP, now = Date.now()): Promise<boolean> {
  const key = dayKey(now);
  const used = num(await store.getCached(key).catch(() => null));
  if (used >= cap) return false;
  await store.setCached(key, String(used + 1), 2 * 86400).catch(() => {});
  return true;
}

export async function checksToday(store: LimitStore, now = Date.now()): Promise<number> {
  return num(await store.getCached(dayKey(now)).catch(() => null));
}

/** Takes one of the 4 browser slots, or null when all are busy. A slot frees itself after 2 minutes. */
export async function takeBrowserSlot(store: LimitStore, checkId: string): Promise<number | null> {
  for (let i = 0; i < MAX_BROWSERS; i++) {
    const key = `avail:browser:${i}`;
    if (await store.getCached(key).catch(() => "busy")) continue;
    await store.setCached(key, checkId, BROWSER_SLOT_SECONDS).catch(() => {});
    return i;
  }
  return null;
}

export async function freeBrowserSlot(store: LimitStore, slot: number): Promise<void> {
  await store.setCached(`avail:browser:${slot}`, "", 1).catch(() => {});
}
