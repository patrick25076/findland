// findland.app/map: every business in town as a pixel, coloured by how an assistant books it. Refreshes itself.
import { connection } from "next/server";
import { page } from "@/edition-site/shell";
import { REACH_LABEL, townReach, type ReachDot } from "@/edition-site/reach";

const GRID = 1.25;
const snap = (v: number) => (Math.round((v * 100) / GRID) * GRID).toFixed(2);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function pixels(list: ReachDot[]): string {
  return list
    .map((d, i) => {
      const lit = Boolean(d.reach);
      const size = lit ? GRID : GRID * 0.55;
      const off = (GRID - size) / 2 - GRID / 2;
      return `<rect class="m-px ${lit ? `m-${d.reach}` : "m-none"}" data-i="${i}" x="${(Number(snap(d.x)) + off).toFixed(2)}" y="${(Number(snap(d.y)) + off).toFixed(2)}" width="${size.toFixed(2)}" height="${size.toFixed(2)}"><title>${esc(d.name)}</title></rect>`;
    })
    .join("");
}

export async function GET() {
  await connection();
  const r = await townReach();
  const kinds = Object.keys(REACH_LABEL) as (keyof typeof REACH_LABEL)[];
  const chips = [`<button type="button" data-k="all" aria-pressed="true"><b>${r.total}</b>All businesses</button>`]
    .concat(kinds.map((k) => `<button type="button" data-k="${k}" aria-pressed="false"><i class="sq k-${k}"></i><b>${r.counts[k]}</b>${REACH_LABEL[k]}</button>`))
    .join("");
  const body = `    <section class="page-head map-head" aria-labelledby="map-title"><div class="wrap story-head">
      <h1 id="map-title">Every business, live.</h1>
      <p class="lede" id="map-count" aria-live="polite"><b>${r.total}</b> businesses in ${r.town}, read from their own websites. Each square is one an assistant can book. The colour says how FindLand reaches the owner.</p>
    </div></section>
    <section class="map-stage" aria-label="Map of ${r.town}"><div class="wrap">
      <div class="map-chips" role="group" aria-label="Show on the map">${chips}</div>
      <figure class="town-map pixel-map" data-k="all" data-reveal>
        <svg id="town-svg" viewBox="0 0 100 62" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="map-title">
          <defs><filter id="m-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
          <g id="town-dots" transform="translate(0 -19)" filter="url(#m-glow)">${pixels(r.dots)}</g>
        </svg>
        <div class="map-tip" id="map-tip" hidden></div>
        <figcaption><span>${r.town} centre, about 4 km each way</span><span class="m-updated" id="map-updated">Updated just now</span></figcaption>
      </figure>
      <div class="page-cta-row map-actions"><a class="button bright" href="/owners">Claim your business</a><a class="button ghost" href="/live">Watch bookings on the live screen</a></div>
    </div></section>`;
  return page({
    path: "/map",
    title: `FindLand live map: ${r.total} businesses in ${r.town}`,
    description: `Every business in ${r.town} an AI assistant can book through FindLand, by phone call, web form, email or their own booking link. Updated live.`,
    body,
    scripts: ["/edition/map.js"],
  });
}
