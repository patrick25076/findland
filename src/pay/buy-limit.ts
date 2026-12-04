import { callerOf, defaultCounter } from "@/safe/limits";

const PER_HOUR = 20;

/** True when this visitor has started too many checkouts in the last hour. Counter down: let through. */
export async function buyLimit(headers: Headers): Promise<boolean> {
  try {
    const hour = Math.floor(Date.now() / 3_600_000);
    return (await defaultCounter().incr(`findland:limit:buy:${callerOf(headers).id}:${hour}`, 7200)) > PER_HOUR;
  } catch {
    return false;
  }
}
