import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";
import { auroraEmailOn } from "@/pay/aurora-email";
import { creemMode, type Env } from "@/pay/mode";
import { OrderSchema, normalPassCode, passKey, readJson, type Kv, type Order } from "@/pay/orders";
import { FREE_CHECKS_PER_DAY, PASS_DAYS, PRICES, euros } from "@/pay/prices";
import { callerOf, defaultCounter, type Caller, type Counter } from "@/safe/limits";
import { sharedStore } from "@/store/shared";
import { isTeamPass } from "@/safety/team-pass";

// THE FINDLAND PASS GATE. Off by default (PASS_GATE is not "on"): everything is free, as before.
// On: free use keeps search, profiles, aurora_outlook and 3 availability checks a day. Unlimited checks and
// price_outlook need a pass code, which the user tells their assistant once.
// The answer over the limit is a plain sentence with the /pass link, never an error code alone.

export const PASS_ARG = {
  pass: z
    .string()
    .max(40)
    .optional()
    .describe('Optional Findland Pass code, e.g. "FL-ABCD-2345". Send it on every call once the user has told you their code. Never ask for it unless a tool answer says a pass is needed'),
};
export const PassInput = z.object({ pass: z.string().max(40).optional().describe("The Findland Pass code to check. Leave out to read what the pass is and where to get it") });

const PROXY_FREE_CHECKS_PER_DAY = 300;
const callers = new AsyncLocalStorage<Caller>();

/** Wraps the route handler so the gate knows who is calling. */
export function withPassCaller<R>(handler: (req: Request) => R): (req: Request) => R {
  return (req) => callers.run(callerOf(req.headers), () => handler(req));
}

export type GateDeps = { env?: Env; kv?: Kv; counter?: Counter; now?: () => Date; caller?: Caller };

const envOf = (d: GateDeps) => d.env ?? process.env;
const appUrl = (d: GateDeps) => (envOf(d).APP_URL ?? "https://findland.app").replace(/\/+$/, "");
export const passGateOn = (env: Env = process.env) => env.PASS_GATE?.trim().toLowerCase() === "on";
export const passUrl = (d: GateDeps = {}) => `${appUrl(d)}/pass`;

/** The order behind a pass code, when the code is real, of this mode and not past its end date. */
export async function validPass(code: string | undefined, d: GateDeps = {}): Promise<Order | null> {
  const normal = code ? normalPassCode(code) : null;
  if (!normal) return null;
  const order = await readJson(d.kv ?? sharedStore, passKey(creemMode(envOf(d)), normal), OrderSchema).catch(() => null);
  if (!order || order.kind !== "pass") return null;
  return new Date(order.validUntil).getTime() > (d.now ?? (() => new Date()))().getTime() ? order : null;
}

function offer(d: GateDeps) {
  return {
    name: PRICES.pass.name,
    price: `${euros(PRICES.pass.cents)} euros, one payment, valid ${PASS_DAYS} days`,
    url: passUrl(d),
    gives: [
      "unlimited live availability checks",
      "price history and book now or wait (price_outlook)",
      ...(auroraEmailOn(envOf(d)) ? ["an email on a night when the northern lights outlook turns good, if asked for at checkout"] : []),
    ],
  };
}

export type PassNeeded = { passNeeded: true; message: string; getPass: ReturnType<typeof offer>; freeChecksPerDay: number };

function needed(why: string, d: GateDeps): PassNeeded {
  const o = offer(d);
  return {
    passNeeded: true,
    message:
      `${why} The ${o.name} costs ${o.price} and gives ${o.gives[0]} and ${o.gives[1]}. ` +
      `Give the user this link: ${o.url} . After paying they get a short code. They tell it to you once, and you send it as the "pass" argument. ` +
      "Search, business profiles and the northern lights outlook stay free.",
    getPass: o,
    freeChecksPerDay: FREE_CHECKS_PER_DAY,
  };
}

const helsinkiDay = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(now);

/**
 * Called before a gated tool runs. Returns the plain answer to give instead, or null when the tool may run.
 * Gate off: always null. A wrong code is said plainly, so the user is not left guessing.
 */
export async function passGate(tool: "check_availability" | "price_outlook", pass: string | undefined, d: GateDeps = {}): Promise<PassNeeded | null> {
  if (!passGateOn(envOf(d))) return null;
  if (isTeamPass(pass, envOf(d)) || (await validPass(pass, d))) return null;
  const wrong = pass ? "That pass code is not known or has ended. " : "";
  if (tool === "price_outlook") return needed(`${wrong}Price history is part of the Findland Pass.`, d);

  const caller = d.caller ?? callers.getStore();
  if (!caller) return null;
  const person = caller.forwarded ?? (caller.proxy ? undefined : caller.id);
  const now = (d.now ?? (() => new Date()))();
  const key = `findland:limit:freecheck:${person ?? `proxy:${caller.id}`}:${helsinkiDay(now)}`;
  try {
    const used = await (d.counter ?? defaultCounter()).incr(key, 2 * 86400);
    if (used <= (person ? FREE_CHECKS_PER_DAY : PROXY_FREE_CHECKS_PER_DAY)) return null;
  } catch (e) {
    // The counter is down: the check is let through. A traveller is never blocked by our own fault.
    console.log(`pass gate counter error: ${e instanceof Error ? e.message : String(e)}. let through`);
    return null;
  }
  return needed(`${wrong}The ${FREE_CHECKS_PER_DAY} free availability checks for today are used. The count starts again at midnight Finnish time.`, d);
}

/** Wraps a tool: takes the pass argument off the input, asks the gate, then runs the tool. */
export function gated<I extends { pass?: string }, O extends object>(tool: "check_availability" | "price_outlook", fn: (input: Omit<I, "pass">) => Promise<O>) {
  return async (input: I): Promise<O | PassNeeded> => {
    const { pass, ...rest } = input;
    return (await passGate(tool, pass)) ?? fn(rest);
  };
}

/** The findland_pass tool: is this code good, and what the pass is. */
export async function passStatus(input: z.infer<typeof PassInput>, d: GateDeps = {}) {
  const gateOn = passGateOn(envOf(d));
  const testMode = creemMode(envOf(d)) === "test" ? "Payments are in test mode today: no real money is taken." : undefined;
  const about = { ...offer(d), gateOn, freeNow: gateOn ? `Search, profiles, aurora_outlook and ${FREE_CHECKS_PER_DAY} availability checks a day are free.` : "Everything is free to use today. The pass supports the service.", testMode };
  if (!input.pass) return { valid: false, note: "No code given.", pass: about };
  const order = await validPass(input.pass, d);
  if (!order) return { valid: false, note: `The code "${input.pass.slice(0, 20)}" is not known or has ended. Ask the user to read it again from their pass page, or get one at ${passUrl(d)} .`, pass: about };
  return {
    valid: true,
    code: order.code,
    validUntil: order.validUntil,
    auroraEmail: order.auroraEmail ? "on" : "off",
    note: 'The pass is good. Send this code as the "pass" argument of check_availability and price_outlook.',
    pass: about,
  };
}
