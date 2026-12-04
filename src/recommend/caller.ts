import { AsyncLocalStorage } from "node:async_hooks";
import { callerOf } from "@/safe/limits";

// Who is calling, kept for the length of one request, so the order among equal results can turn per caller.
// Only a short id made by safe1's callerOf is kept. Nothing is stored after the request.
const callers = new AsyncLocalStorage<string>();

export function withRotationCaller<R>(handler: (req: Request) => R): (req: Request) => R {
  return (req) => {
    const c = callerOf(req.headers);
    return callers.run(c.forwarded ?? c.id, () => handler(req));
  };
}

/** What turns the order among equals: the day in Finland and the caller. */
export function rotationSeed(now = Date.now()): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" }).format(new Date(now));
  return `${day}|${callers.getStore() ?? "no-caller"}`;
}
