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
      <h1 id="map-title">Lapland, live.</h1>
      <p class="lede" id="map-count" aria-live="polite"><b>${r.total}</b> businesses in ${r.towns.length} Lapland towns and resorts, from their own websites, OpenStreetMap and Finland’s business register. The colour shows how each one takes bookings. Grey means we hold no phone, form or email for it yet.</p>
    </div></section>
    <section class="map-stage" aria-label="Map of Lapland"><div class="wrap">
      <div class="map-chips" role="group" aria-label="Show on the map">${chips}</div>
      <link rel="stylesheet" href="/edition/map-towns.css">
      <div class="map-towns" role="group" aria-label="Go to a town">${[`<button type="button" data-town="all">All Lapland</button>`]
        .concat(r.towns.map((t) => `<button type="button" data-town="${t.key}" data-lat="${t.centre[0]}" data-lng="${t.centre[1]}"${t.key === "rovaniemi" ? ' aria-pressed="true"' : ' aria-pressed="false"'}>${esc(t.name)}<b>${t.total}</b></button>`))
        .join("")}</div>
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.20.0/dist/maplibre-gl.css">
      <figure class="town-map real-map" data-k="all" data-reveal>
        <div id="town-map" class="real-map-box" role="img" aria-label="Map of Lapland: every business FindLand knows in ${r.towns.length} towns and resorts, coloured by how it takes bookings"></div>
        <div class="map-tip" id="map-tip" hidden></div>
        <figcaption><span id="map-place">${esc(r.town)}</span><span class="m-updated" id="map-updated">Updated just now</span></figcaption>
      </figure>
      <script type="application/json" id="map-data">${JSON.stringify(r).replace(/</g, "\\u003c")}</script>
      <div class="page-cta-row map-actions"><a class="button bright" href="/owners">Claim your business</a><a class="button ghost" href="/live">Watch bookings on the live screen</a></div>
    </div></section>`;
  return page({
    path: "/map",
    title: `FindLand live map: ${r.total} businesses in ${r.towns.length} Lapland towns`,
    description: `Every business FindLand knows in Lapland, from Rovaniemi and Levi to Utsjoki, coloured by how it takes bookings: phone call, web form, email or its own booking link. Updated live.`,
    body,
    scripts: ["/edition/map.js"],
  });
}
