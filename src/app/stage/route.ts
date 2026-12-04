import { createHash } from "node:crypto";
import { defaultCounter } from "@/safe/limits";
import { STAGE_COOKIE, STAGE_COOKIE_SECONDS, safeNext, stageAllowedRequest, stageCookieValue, stageKeyMatches, stageKeyState } from "@/safety/stage-key";

// The one place the team types the stage key. A right key sets a cookie for 30 days and goes on to the page asked for.
const TRIES = 10;
const TRY_WINDOW_SECONDS = 600;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(next: string, note: string, status = 200): Response {
  const body =
    stageKeyState() === "closed"
      ? `<p><strong>The team pages are closed.</strong> The variable STAGE_KEY is not set on this server, or is shorter than 12 characters. The lead sets it on Vercel, then this page asks for it.</p>`
      : `<form method="post" action="/stage"><input type="hidden" name="next" value="${esc(next)}">
<label for="key">Stage key</label><br>
<input id="key" name="key" type="password" autocomplete="current-password" autofocus required style="padding:12px;font-size:18px;width:100%;box-sizing:border-box;margin:8px 0 12px">
<button style="padding:14px 20px;font-size:18px;cursor:pointer">Open</button></form>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Team pages, Findland</title></head>
<body style="margin:0"><main style="max-width:420px;margin:0 auto;padding:48px 24px;font-family:system-ui,sans-serif;line-height:1.5">
<h1 style="font-size:24px">Findland team pages</h1>
<p>The demo switches and owner pages are for the team. Enter the stage key once. This browser keeps it for 30 days.</p>
${note ? `<p role="alert" style="color:#b00020"><strong>${esc(note)}</strong></p>` : ""}
${body}
</main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}

export function GET(req: Request) {
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  if (stageKeyState() !== "closed" && stageAllowedRequest(req)) return new Response(null, { status: 303, headers: { location: next } });
  return page(next, "");
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const next = safeNext(form ? String(form.get("next") ?? "") : null);
  if (stageKeyState() === "closed") return page(next, "", 503);
  // A guesser gets 10 tries in 10 minutes from one address. The address is hashed, never stored raw.
  const ip = req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const who = createHash("sha256").update(`stage|${ip}`).digest("hex").slice(0, 20);
  const tries = await defaultCounter()
    .incr(`findland:limit:stage:${who}`, TRY_WINDOW_SECONDS)
    .catch(() => 0);
  if (tries > TRIES) return page(next, "Too many tries. Wait 10 minutes.", 429);
  if (stageKeyState() === "set" && !stageKeyMatches(form ? String(form.get("key") ?? "") : "")) return page(next, "That key is not right.", 401);
  const key = process.env.STAGE_KEY?.trim() ?? "";
  const cookie = `${STAGE_COOKIE}=${stageCookieValue(key)}; Path=/; Max-Age=${STAGE_COOKIE_SECONDS}; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
  return new Response(null, { status: 303, headers: { location: next, "set-cookie": cookie, "cache-control": "no-store" } });
}
