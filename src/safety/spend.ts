// SPEND. Two kinds of cap keep a stranger who loops a tool from burning our credits:
// 1. per person and day, for each tool that costs money or another site's patience (TOOL_PER_DAY, counted in
//    checkLimit of src/safe/limits.ts next to the 120 a minute)
// 2. per outside service and day, for the whole site (spendGate below, and the caps each service already has)
//
// What exists, 4 December:
// | Service            | Per day, whole site                         | Per person                                   |
// | Keenable           | 20,000 requests (this file, in the gate)    | ask_business 200, find_businesses 1,500 a day |
// | boat browsers      | 1,500 checks, 4 at once (availability/limits) | check_availability 200 a day               |
// | Kiwi flight search | 600 searches (atlas/kiwi)                   | get_there 60, plan_weekend 60 a day          |
// | OpenAI             | 5 dollars, 5,000 calls, build scripts only  | no tool calls it                             |
// | Anthropic          | only the answer reader of a demo booking    | 60 request_booking a day                     |
// | Twilio, voice      | only while stage calls are on: 1 call in flight, 6 per ON window (stage-call-cap.ts) | 60 request_booking a day |
// | Resend             | off unless three variables are set, then one email a night per pass, cron secret needed | none needed  |
// | Google             | used by voice-live only, behind the stage switch                                        | none needed  |

import type { Counter } from "@/safe/limits";
import { redisEnv } from "@/store/redis-client";

/** Calls one person may make to a tool in a day. A tool that is not here has only the 120 a minute. */
export const TOOL_PER_DAY: Record<string, number> = {
  find_businesses: 1500,
  local_tips: 1500,
  compare_offers: 600,
  aurora_outlook: 600,
  price_outlook: 600,
  recommend: 600,
  ask_business: 200,
  check_availability: 200,
  get_there: 60,
  plan_weekend: 60,
};
/** Our own public server, when it does not say who its user is: this many people's worth in total. */
export const PROXY_PEOPLE = 200;

/** One address (a train, a hotel) gets this many people's worth of each daily count, whatever names it sends. */
export const ADDRESS_PEOPLE = 50;

export const KEENABLE_PER_DAY = 20_000;

const helsinkiDay = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(now);

export function toolDayMessage(tool: string, max: number): string {
  return (
    `Daily limit reached: this connector answers ${max} ${tool} calls a day for one user, and the count starts again at midnight Finnish time. ` +
    "The other tools still work. Nothing is wrong with the request itself."
  );
}

type Gate = { day: string; seen: number; logged: boolean };
const gates = new Map<string, Gate>();

/**
 * A daily cap for one outside service, for the whole site. Answers at once from memory and counts in the
 * shared store behind the answer, so an honest call waits for nothing. Each server instance learns the shared
 * count with its next call, so the cap can be passed by a few calls, never by many.
 * Counter down: calls go through and are counted in memory only.
 */
export function spendGate(
  service: string,
  perDay: number,
  counter: () => Counter,
  now: () => Date = () => new Date(),
  shared: () => boolean = () => redisEnv() !== null,
) {
  return {
    /**
     * For a paid call: counted in the shared store before it is sent, across every server instance. When the shared
     * store is set up but does not answer, the call is refused (fail closed): the day's spend cannot be counted.
     * Without a shared store (a laptop, the tests) the count in memory decides, as allow() does.
     */
    async take(): Promise<boolean> {
      const day = helsinkiDay(now());
      let g = gates.get(service);
      if (!g || g.day !== day) gates.set(service, (g = { day, seen: 0, logged: false }));
      if (g.seen >= perDay) {
        if (!g.logged) console.log(`spend ${service}: daily cap of ${perDay} reached, calls are refused until midnight Finnish time`);
        g.logged = true;
        return false;
      }
      g.seen++;
      if (!shared()) return true;
      try {
        const n = await Promise.race([
          counter().incr(`findland:spend:${service}:${day}`, 2 * 86_400),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("no answer in 1500ms")), 1500).unref?.()),
        ]);
        if (n > g.seen) g.seen = n;
        return n <= perDay;
      } catch (e) {
        console.log(`spend ${service}: the shared count did not answer (${e instanceof Error ? e.message : String(e)}), call refused (fail closed)`);
        return false;
      }
    },
    allow(): boolean {
      const day = helsinkiDay(now());
      let g = gates.get(service);
      if (!g || g.day !== day) gates.set(service, (g = { day, seen: 0, logged: false }));
      if (g.seen >= perDay) {
        if (!g.logged) console.log(`spend ${service}: daily cap of ${perDay} reached, calls are refused until midnight Finnish time`);
        g.logged = true;
        return false;
      }
      g.seen++;
      const mine = g;
      try {
        void counter()
          .incr(`findland:spend:${service}:${day}`, 2 * 86_400)
          .then((n) => {
            if (n > mine.seen) mine.seen = n;
          })
          .catch(() => {});
      } catch {
        // No counter: the count in memory still holds for this server instance.
      }
      return true;
    },
    usedToday: () => gates.get(service)?.seen ?? 0,
  };
}

/** For tests. */
export function resetSpendGates(): void {
  gates.clear();
}
