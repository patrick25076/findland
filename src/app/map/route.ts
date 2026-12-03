// findland.app/map: every business in town, one dot each, green when it takes bookings. Refreshes itself.
import { connection } from "next/server";
import { townCount, type TownDot } from "@/landing/town-count";
import { page } from "@/edition-site/shell";

const n = (v: number) => (v * 100).toFixed(2);

function dots(list: TownDot[]): string {
  const found = list.filter((d) => !d.bookable).map((d) => `<circle class="m-dot" cx="${n(d.x)}" cy="${n(d.y)}" r="0.42"/>`);
  const open = list
    .filter((d) => d.bookable)
    .map((d) => `<g class="m-open"><circle class="m-ring" cx="${n(d.x)}" cy="${n(d.y)}" r="1.6"/><circle class="m-on" cx="${n(d.x)}" cy="${n(d.y)}" r="0.8"/></g>`);
  return found.join("") + open.join("");
}

export async function GET() {
  await connection();
  const { town, total, bookable, dots: list } = await townCount();
  const body = `    <section class="page-head map-head" aria-labelledby="map-title"><div class="wrap story-head">
      <h1 id="map-title">Every business, live.</h1>
      <p class="lede" id="map-count" aria-live="polite"><b>${total}</b> businesses in ${town} can now be found by AI assistants. <b class="m-green">${bookable}</b> ${bookable === 1 ? "takes" : "take"} bookings.</p>
    </div></section>
    <section class="map-stage" aria-label="Map of ${town}"><div class="wrap">
      <figure class="town-map" data-reveal>
        <svg id="town-svg" viewBox="0 0 100 62" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="map-caption">
          <g id="town-dots" transform="translate(0 -19)">${dots(list)}</g>
        </svg>
        <figcaption id="map-caption"><span><i class="k-found"></i>Found from its own website</span><span><i class="k-open"></i>Takes bookings from assistants</span><span class="m-updated" id="map-updated">Updated just now</span></figcaption>
      </figure>
      <div class="page-cta-row map-actions"><a class="button bright" href="/owners">Claim your business</a><a class="button ghost" href="/live">Watch bookings on the live screen</a></div>
    </div></section>`;
  return page({
    path: "/map",
    title: `FindLand live map: ${total} businesses in ${town}`,
    description: `Every business in ${town} that AI assistants can find through FindLand, and the ones that take bookings. Updated live.`,
    body,
    scripts: ["/edition/map.js"],
  });
}
