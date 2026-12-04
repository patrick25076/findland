import { AsyncLocalStorage } from "node:async_hooks";
import { inputProblem } from "./input";
import { callerOf, checkLimit, type Caller } from "./limits";
import { isTeamPass, passOf } from "@/safety/team-pass";

// One place the route calls before a tool runs: who is calling (kept for the length of the request),
// the limits, the text lengths and the dates.
const callers = new AsyncLocalStorage<Caller>();

/** Wraps the route handler so every tool call of this request knows its caller. */
export function withCaller<R>(handler: (req: Request) => R): (req: Request) => R {
  return (req) => callers.run(callerOf(req.headers), () => handler(req));
}

/** The plain refusal for this call, or null when the tool may run. */
export async function refusalFor(tool: string, input: unknown): Promise<{ error: string; limited?: true; retryAfterSeconds?: number } | null> {
  const bad = inputProblem(tool, input);
  if (bad) return { error: bad };
  // sec1: a call that carries one of the team's codes (TEAM_PASSES) skips the limits per person and address.
  if (isTeamPass(passOf(input))) return null;
  const hit = await checkLimit(callers.getStore(), tool);
  return hit ? { error: hit.message, limited: true, retryAfterSeconds: hit.retryAfterSeconds } : null;
}
