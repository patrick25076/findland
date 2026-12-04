import { createHash, timingSafeEqual } from "node:crypto";

// THE STAGE KEY. One shared secret, the variable STAGE_KEY, guards every page and route that changes
// something for the team: the "stage calls" switch, wallet resets, the demo price, rebuilds and owner pages.
// The team types it once at /stage and a cookie keeps it for 30 days. Scripts send it as the header x-stage-key.
// In production a missing or short key closes all of these (fail closed). On a developer's machine with no
// key they stay open, so local work and tests need no setup.

export const STAGE_COOKIE = "findland_stage";
export const STAGE_HEADER = "x-stage-key";
export const STAGE_COOKIE_SECONDS = 30 * 24 * 3600;
export const MIN_KEY_LENGTH = 12;

type Env = Record<string, string | undefined>;

const keyOf = (env: Env) => {
  const key = env.STAGE_KEY?.trim() ?? "";
  return key.length >= MIN_KEY_LENGTH ? key : null;
};
const inProduction = (env: Env) => env.NODE_ENV === "production" || Boolean(env.VERCEL);

/** set: a key guards the routes. open: no key on a developer's machine. closed: no key in production. */
export function stageKeyState(env: Env = process.env): "set" | "open" | "closed" {
  if (keyOf(env)) return "set";
  return inProduction(env) ? "closed" : "open";
}

const sha = (text: string) => createHash("sha256").update(text).digest();
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

/** What the cookie holds: a hash of the key, so the key itself never sits in a browser. */
export const stageCookieValue = (key: string) => sha(`findland-stage|${key}`).toString("hex");

/** True when the typed key is the right one. Compared in constant time. */
export function stageKeyMatches(given: string | null | undefined, env: Env = process.env): boolean {
  const key = keyOf(env);
  return Boolean(key && given && same(given.trim(), key));
}

/** True when this caller may use the team's pages: the cookie from /stage or the key in the x-stage-key header. */
export function stageAllowed(given: { cookie?: string | null; header?: string | null }, env: Env = process.env): boolean {
  const state = stageKeyState(env);
  if (state === "open") return true;
  if (state === "closed") return false;
  const key = keyOf(env)!;
  if (given.header && same(given.header.trim(), key)) return true;
  return Boolean(given.cookie && same(given.cookie, stageCookieValue(key)));
}

function cookieFrom(header: string | null, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

export function stageAllowedRequest(req: Request, env: Env = process.env): boolean {
  return stageAllowed({ cookie: cookieFrom(req.headers.get("cookie"), STAGE_COOKIE), header: req.headers.get(STAGE_HEADER) }, env);
}

/** For a route: the refusal to return, or null when the caller may go on. */
export function stageRefusal(req: Request, env: Env = process.env): Response | null {
  if (stageAllowedRequest(req, env)) return null;
  return Response.json(
    { error: "This address is for the Findland team. Open /stage and enter the stage key, or send it in the x-stage-key header." },
    { status: 401, headers: { "cache-control": "no-store" } },
  );
}

/** Where to go after the key was typed: only a path on this site. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !/^\/[A-Za-z0-9\-._~/?&=%[\]]*$/.test(next) || next.startsWith("//")) return "/demo-business/reset";
  return next;
}
