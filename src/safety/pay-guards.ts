import { createHash } from "node:crypto";
import type { Counter } from "@/safe/limits";

// Small guards for the pages that take money (review notes: tasks/NOTE-for-pay1-security.md).

/** The address as a hash. A new client name does not change it. The raw address is never stored. */
export function addressOf(headers: Headers, salt = "pay"): string {
  const ip = headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHash("sha256").update(`${salt}|${ip}`).digest("hex").slice(0, 20);
}

export const CODE_TRIES_PER_HOUR = 20;

/**
 * True when this address has tried too many pass codes this hour. Every try counts, right or wrong, so the
 * page cannot be used to find out which codes exist. Counter down: refused, a stop link can wait a minute.
 */
export async function tooManyCodeTries(headers: Headers, counter: Counter, now = Date.now()): Promise<boolean> {
  try {
    const hour = Math.floor(now / 3_600_000);
    return (await counter.incr(`findland:limit:code:${addressOf(headers, "code")}:${hour}`, 7200)) > CODE_TRIES_PER_HOUR;
  } catch {
    return true;
  }
}

/**
 * Keeps one result for a short time, so a page that anyone can reload does not call an outside service on
 * every load. One read in flight at a time; a failed read is not kept.
 */
export function keptFor<T>(seconds: number, read: () => Promise<T>, now: () => number = Date.now) {
  let kept: { at: number; value: T } | null = null;
  let running: Promise<T> | null = null;
  return async (): Promise<T> => {
    if (kept && now() - kept.at < seconds * 1000) return kept.value;
    running ??= read()
      .then((value) => {
        kept = { at: now(), value };
        return value;
      })
      .finally(() => {
        running = null;
      });
    return running;
  };
}
