import { logoFact } from "@/doors/card/door-look";
import { services } from "../../../services";

// Serves a door's own logo from our address, so the card can read its colours. Only the URL stored on the door.
export async function GET(_req: Request, ctx: RouteContext<"/earnings/logo/[doorId]">) {
  const { doorId } = await ctx.params;
  const { store } = await services();
  const door = await store.getDoor(doorId);
  const url = door && logoFact(door)?.value;
  if (!url || !/^https?:\/\//.test(url)) return new Response("no logo", { status: 404 });

  const started = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "follow" });
    const type = res.headers.get("content-type") ?? "";
    const ok = res.ok && type.startsWith("image/");
    console.log(`logo fetch ${new URL(url).host} ${Date.now() - started}ms ${ok ? "ok" : `error ${res.status} ${type}`}`);
    if (!ok) return new Response("logo unavailable", { status: 502 });
    const body = await res.arrayBuffer();
    if (body.byteLength > 1_000_000) return new Response("logo too large", { status: 502 });
    return new Response(body, {
      headers: { "content-type": type, "cache-control": "public, max-age=3600" },
    });
  } catch (e) {
    console.log(`logo fetch ${new URL(url).host} ${Date.now() - started}ms error ${(e as Error).name}`);
    return new Response("logo unavailable", { status: 502 });
  }
}
