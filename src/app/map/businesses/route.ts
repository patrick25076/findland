// The businesses for the home page's ring of cards: the same doors as /live and /map, a short public view of each.
import { connection } from "next/server";
import { mergedDoors } from "@/landing/town-count";

const host = (url?: string) => {
  try { return url ? new URL(url).host.replace(/^www\./, "") : ""; } catch { return ""; }
};

export async function GET() {
  await connection();
  const { town, doors } = await mergedDoors();
  const list = doors
    // Sample doors from tests use .example addresses: they are not real businesses, so the ring leaves them out.
    .filter((d) => d.status !== "off" && d.name && d.name.length <= 60 && !host(d.website).endsWith(".example"))
    .map((d) => {
      const offer = d.offers?.[0];
      return {
        name: d.name,
        kind: ((d as { kind?: string }).kind ?? "").slice(0, 40),
        host: host(d.website),
        offer: offer ? String(offer.name).slice(0, 70) : "",
        price: offer?.price ? String(offer.price).slice(0, 24) : "",
        bookable: d.status === "claimed",
      };
    })
    .sort((a, b) => Number(b.bookable) - Number(a.bookable) || Number(Boolean(b.offer)) - Number(Boolean(a.offer)))
    .slice(0, 80);
  return Response.json({ town, total: doors.length, list }, { headers: { "cache-control": "public, s-maxage=60" } });
}
