import { defaultCounter } from "@/safe/limits";
import { addressOf } from "@/safety/pay-guards";

const PER_HOUR = 20;

/** True when this visitor has started too many checkouts in the last hour. Counter down: let through. */
export async function buyLimit(headers: Headers): Promise<boolean> {
  try {
    const hour = Math.floor(Date.now() / 3_600_000);
    // sec1: counted on the address alone, so a new client name does not start a new count.
    return (await defaultCounter().incr(`findland:limit:buy:${addressOf(headers, "buy")}:${hour}`, 7200)) > PER_HOUR;
  } catch {
    return false;
  }
}
