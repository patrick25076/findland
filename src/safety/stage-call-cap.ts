import type { Counter } from "@/safe/limits";
import type { FindCache } from "@/find/fast-find";

// While stage calls are ON a stranger's assistant can also make the team's test phone ring. Two caps keep the
// stage usable: one call in flight at a time, and 6 calls per ON window. Every press of the ON switch starts a
// new window with a fresh 6. A refused call falls back to the confirm page, as with stage calls off.

export const CALLS_PER_WINDOW = 6;
/** A call counts as in flight until its booking is answered, and at most this long. */
export const IN_FLIGHT_SECONDS = 120;
const WINDOW_KEY = "stage-calls:window";
const FLIGHT_KEY = "stage-calls:flight";

export type StageCapDeps = {
  cache: FindCache;
  counter: Counter;
  /** True while the booking still waits for the owner's answer. */
  stillOpen: (bookingId: string) => Promise<boolean>;
  now?: () => number;
};

/** Called by the ON switch: a new window, the count starts again. */
export async function newStageWindow(cache: FindCache, now = Date.now()): Promise<void> {
  await cache.setCached(WINDOW_KEY, String(now), 2 * 3600);
  await cache.setCached(FLIGHT_KEY, "none", 60);
}

/** Null when this call may start (and it is now counted), or the plain reason why not. Store trouble: no call. */
export async function takeStageCall(bookingId: string, d: StageCapDeps): Promise<string | null> {
  const now = (d.now ?? Date.now)();
  try {
    const flight = await d.cache.getCached(FLIGHT_KEY);
    const [id, at] = (flight ?? "").split("|");
    if (id && id !== bookingId && Number(at) > now - IN_FLIGHT_SECONDS * 1000 && (await d.stillOpen(id))) {
      return "another stage call is still ringing, one call at a time";
    }
    const window = (await d.cache.getCached(WINDOW_KEY)) ?? "first";
    const used = await d.counter.incr(`findland:stage-calls:${window}`, 2 * 3600);
    if (used > CALLS_PER_WINDOW) return `the ${CALLS_PER_WINDOW} calls of this stage window are used, press the stage calls switch again for ${CALLS_PER_WINDOW} more`;
    await d.cache.setCached(FLIGHT_KEY, `${bookingId}|${now}`, IN_FLIGHT_SECONDS);
    return null;
  } catch (e) {
    console.log(`stage call cap store error: ${e instanceof Error ? e.message : String(e)}`);
    return "the store that counts stage calls did not answer";
  }
}
