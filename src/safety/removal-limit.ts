import { createHash } from "node:crypto";
import type { Counter } from "@/safe/limits";

// "Remove my listing" stays open to an honest owner with no login. So that one script cannot switch off the
// whole town, one address may remove 2 listings a day and everyone together 15 a day. Counter down: refused.
export const REMOVALS_PER_ADDRESS = 2;
export const REMOVALS_PER_DAY = 15;

const helsinkiDay = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(now);

/** The address as a hash, so the raw address is never stored. */
export function removerOf(headers: Headers): string {
  const ip = headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHash("sha256").update(`remove|${ip}`).digest("hex").slice(0, 20);
}

/** Counts this removal. Returns why it is refused, or null when it may go on. */
export async function removalRefusal(remover: string, counter: Counter, now = new Date()): Promise<string | null> {
  const day = helsinkiDay(now);
  try {
    const mine = await counter.incr(`findland:limit:remove:${remover}:${day}`, 2 * 86400);
    if (mine > REMOVALS_PER_ADDRESS) return `more than ${REMOVALS_PER_ADDRESS} removals today from one address`;
    const all = await counter.incr(`findland:limit:remove:all:${day}`, 2 * 86400);
    if (all > REMOVALS_PER_DAY) return `more than ${REMOVALS_PER_DAY} removals today in total`;
    return null;
  } catch {
    return "the counter cannot be reached";
  }
}
