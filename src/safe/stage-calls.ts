import type { FindCache } from "@/find/fast-find";
import { sharedStore } from "@/store/shared";
import { newStageWindow } from "@/safety/stage-call-cap";

// STAGE CALLS: the one switch that lets a booking request start a phone call. Only the team's own demo
// businesses can be called, the phone that rings is OWNER_TEST_PHONE, and only while this switch is on.
// Off by default. It turns itself off 30 minutes after it was switched on. Store down or unreadable: off.
export const STAGE_CALLS_MINUTES = 30;
const KEY = "stage-calls";

/** The time the switch turns itself off, or null when it is off. */
export async function stageCallsUntil(cache: FindCache = sharedStore, now = Date.now()): Promise<string | null> {
  try {
    const until = await cache.getCached(KEY);
    if (!until) return null;
    const t = Date.parse(until);
    return Number.isFinite(t) && t > now ? new Date(t).toISOString() : null;
  } catch (e) {
    console.log(`stage-calls read error ${String(e)}: treated as off`);
    return null;
  }
}

export async function stageCallsOn(cache: FindCache = sharedStore, now = Date.now()): Promise<boolean> {
  return (await stageCallsUntil(cache, now)) !== null;
}

export async function setStageCalls(on: boolean, cache: FindCache = sharedStore, now = Date.now()): Promise<void> {
  if (!on) return cache.setCached(KEY, "off", 60);
  // Every press gives 30 minutes from that press, so pressing again before the pitch keeps it on.
  await cache.setCached(KEY, new Date(now + STAGE_CALLS_MINUTES * 60_000).toISOString(), STAGE_CALLS_MINUTES * 60);
  // sec1: every press starts a new window of 6 calls (src/safety/stage-call-cap.ts).
  await newStageWindow(cache, now);
}

/** For tests: a cache where stage calls are on and nothing else is kept. */
export const stageOnCache = (): FindCache => ({
  getCached: async (key) => (key === KEY ? new Date(Date.now() + 60_000).toISOString() : null),
  setCached: async () => {},
});

export const STAGE_OFF_WHY = "This is a demo business of the Findland team. It answers by phone during live demos only.";
