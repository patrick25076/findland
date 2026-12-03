// findland.app/map: every business in town, one dot each, coloured by how an assistant books it. Refreshes itself.
import { connection } from "next/server";
import { page } from "@/edition-site/shell";
import { REACH_LABEL, reachSentence, townReach, type ReachDot } from "@/edition-site/reach";

const n = (v: number) => (v * 100).toFixed(2);

function dots(list: ReachDot[]): string {
  const quiet = list.filter((d) => !d.reach).map((d) => `<circle class="m-dot" cx="${n(d.x)}" cy="${n(d.y)}" r="0.42"/>`);
  const lit = list
    .filter((d) => d.reach)
    .map((d) => `<g class="m-open m-${d.reach}"><circle class="m-ring" cx="${n(d.x)}" cy="${n(d.y)}" r="1.5"/><circle class="m-on" cx="${n(d.x)}" cy="${n(d.y)}" r="0.75"/></g>`);
  return quiet.join("") + lit.join("");
}

export async function GET() {
  await connection();
  const r = await townReach();
  const keys = (Object.keys(REACH_LABEL) as (keyof typeof REACH_LABEL)[])
    .map((k) => `<span><i class="k-${k}"></i>${REACH_LABEL[k]}</span>`)
    .join("");
  const body = `    <section class="page-head map-head" aria-labelledby="map-title"><div class="wrap story-head">
      <h1 id="map-title">Every business, live.</h1>
      <p class="lede" id="map-count" aria-live="polite">${reachSentence(r)}</p>
    </div></section>
    <section class="map-stage" aria-label="Map of ${r.town}"><div class="wrap">
      <figure class="town-map" data-reveal>
        <svg id="town-svg" viewBox="0 0 100 62" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="map-caption">
          <g id="town-dots" transform="translate(0 -19)">${dots(r.dots)}</g>
        </svg>
        <figcaption id="map-caption">${keys}<span class="m-updated" id="map-updated">Updated just now</span></figcaption>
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
