import { AsyncLocalStorage } from "node:async_hooks";
import { callerOf } from "@/safe/limits";

// Who is calling, kept for the length of one request, so the order among equal results can turn per caller.
// Only a short id made by safe1's callerOf is kept. Nothing is stored after the request.
const callers = new AsyncLocalStorage<string>();

// The public connector calls for many people from one address. With ChatGPT it sends a per user mark
// (x-findland-caller, made from ChatGPT's id for the person). Where it has no such id (Claude), it may send
// x-findland-rotate, any value that stays the same for one conversation. That value only turns the order
// among equal results: it is never used for limits and never stored.
const ROTATE_HEADER = "x-findland-rotate";
const ROTATE_OK = /^[A-Za-z0-9_.:-]{6,80}$/;

export function rotationCallerOf(headers: Headers): string {
  const c = callerOf(headers);
  if (c.forwarded) return c.forwarded;
  const turn = headers.get(ROTATE_HEADER)?.trim();
  return c.proxy && turn && ROTATE_OK.test(turn) ? `${c.id}|${turn}` : c.id;
}

export function withRotationCaller<R>(handler: (req: Request) => R): (req: Request) => R {
  return (req) => callers.run(rotationCallerOf(req.headers), () => handler(req));
}

/** What turns the order among equals: the day in Finland and the caller. */
export function rotationSeed(now = Date.now()): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(new Date(now));
  return `${day}|${callers.getStore() ?? "no-caller"}`;
}
