import { logoFact } from "@/doors/card/door-look";
import { UnsafeUrlError, hostOf, safeFetch } from "@/safety/safe-url";
import { services } from "../../../services";

// Picture types a logo may have. Anything else (a web page, a script) is not passed on.
const LOGO_TYPES = /^image\/(png|jpeg|gif|webp|avif|x-icon|vnd\.microsoft\.icon|svg\+xml)\b/i;

// Serves a door's own logo from our address, so the card can read its colours. Only the URL stored on the door,
// and only when it sits on a host we hold for that business (its website or a page one of its facts came from).
export async function GET(_req: Request, ctx: RouteContext<"/earnings/logo/[doorId]">) {
  const { doorId } = await ctx.params;
  const { store } = await services();
  const door = await store.getDoor(doorId);
  const fact = door && logoFact(door);
  const url = fact?.value;
  if (!door || !url || !/^https?:\/\//.test(url)) return new Response("no logo", { status: 404 });
  const held = [door.website, fact?.sourceUrl, ...door.facts.map((f) => f.sourceUrl)].map(hostOf).filter((h): h is string => Boolean(h));
  // Logos often sit on a file host next to the site (a CDN). Those are opened too, but never a private address.
  const onHeldHost = held.some((h) => hostOf(url) === h || hostOf(url)?.endsWith(`.${h.replace(/^www\./, "")}`));

  const started = Date.now();
  const host = hostOf(url) ?? "?";
  try {
    const res = await safeFetch(url, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type") ?? "";
    const ok = res.ok && LOGO_TYPES.test(type);
    console.log(`logo fetch ${host} ${Date.now() - started}ms ${ok ? "ok" : `error ${res.status} ${type.slice(0, 40)}`}${onHeldHost ? "" : " (other host)"}`);
    if (!ok) return new Response("logo unavailable", { status: 502 });
    const body = await res.arrayBuffer();
    if (body.byteLength > 1_000_000) return new Response("logo too large", { status: 502 });
    return new Response(body, {
      headers: {
        "content-type": type.split(";")[0],
        "cache-control": "public, max-age=3600",
        // An SVG can carry script. Opened on its own it runs in an empty sandbox, never as findland.app.
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "x-content-type-options": "nosniff",
        "content-disposition": "inline; filename=logo",
      },
    });
  } catch (e) {
    const why = e instanceof UnsafeUrlError ? `refused: ${e.message}` : `error ${(e as Error).name}`;
    console.log(`logo fetch ${host} ${Date.now() - started}ms ${why}`);
    return new Response("logo unavailable", { status: 502 });
  }
}
