import { createHash, timingSafeEqual } from "node:crypto";

// TEAM_PASSES: comma separated codes of the team. A tool call that carries one of them in its "pass" argument
// skips the limits per person and per address and is left out of /stats. The caps for the whole site (Keenable,
// browser checks, flight searches) and the hard block on contacting real businesses still hold.
// A code is never logged and never returned in an answer.

const MIN_LENGTH = 8;
const sha = (text: string) => createHash("sha256").update(text).digest();

/** True when the given pass is one of the team's codes. Every code is compared, each in constant time. */
export function isTeamPass(pass: unknown, env: Record<string, string | undefined> = process.env): boolean {
  if (typeof pass !== "string") return false;
  const given = pass.trim();
  if (given.length < MIN_LENGTH || given.length > 200) return false;
  const mine = sha(given);
  let found = false;
  for (const code of (env.TEAM_PASSES ?? "").split(",")) {
    const want = code.trim();
    if (want.length < MIN_LENGTH) continue;
    if (timingSafeEqual(mine, sha(want))) found = true;
  }
  return found;
}

/** The pass argument of a tool input, when there is one. */
export function passOf(input: unknown): unknown {
  return input && typeof input === "object" ? (input as { pass?: unknown }).pass : undefined;
}
