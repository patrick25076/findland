// findland.app/map: the real town map with every business as a pixel square, coloured by how FindLand reaches the
// owner. Refreshes itself.
import { connection } from "next/server";
import { page } from "@/edition-site/shell";
import { REACH_LABEL, townReach } from "@/edition-site/reach";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET() {
  await connection();
  const r = await townReach();
  const kinds = Object.keys(REACH_LABEL) as (keyof typeof REACH_LABEL)[];
  const chips = [`<button type="button" data-k="all" aria-pressed="true"><b>${r.total}</b>All businesses</button>`]
    .concat(kinds.map((k) => `<button type="button" data-k="${k}" aria-pressed="false"><i class="sq k-${k}"></i><b>${r.counts[k]}</b>${REACH_LABEL[k]}</button>`))
    .join("");
  const body = `    <section class="page-head map-head" aria-labelledby="map-title"><div class="wrap story-head">
      <h1 id="map-title">${esc(r.town)}, live.</h1>
      <p class="lede" id="map-count" aria-live="polite"><b>${r.total}</b> businesses in ${r.town}, from their own websites, OpenStreetMap and Finland’s business register. The colour shows how each one takes bookings. Grey means we hold no phone, form or email for it yet.</p>
    </div></section>
    <section class="map-stage" aria-label="Map of ${r.town}"><div class="wrap">
      <div class="map-chips" role="group" aria-label="Show on the map">${chips}</div>
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.20.0/dist/maplibre-gl.css">
      <figure class="town-map real-map" data-k="all" data-reveal>
        <div id="town-map" class="real-map-box" role="img" aria-label="Map of ${esc(r.town)}: every business FindLand knows there, coloured by how it takes bookings"></div>
        <div class="map-tip" id="map-tip" hidden></div>
        <figcaption><span>${r.town}</span><span class="m-updated" id="map-updated">Updated just now</span></figcaption>
      </figure>
      <script type="application/json" id="map-data">${JSON.stringify(r).replace(/</g, "\\u003c")}</script>
      <div class="page-cta-row map-actions"><a class="button bright" href="/owners">Claim your business</a><a class="button ghost" href="/live">Watch bookings on the live screen</a></div>
    </div></section>`;
  return page({
    path: "/map",
    title: `FindLand live map: ${r.total} businesses in ${r.town}`,
    description: `Every business FindLand knows in ${r.town}, coloured by how it takes bookings: phone call, web form, email or its own booking link. Updated live.`,
    body,
    scripts: ["/edition/map.js"],
  });
}
