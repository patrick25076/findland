// Builds data/spot/rovaniemi.spot.json once, from open data. Run by hand: node scripts/spot/build.mjs
// 1. Darkness: NASA GIBS "VIIRS_Black_Marble" night lights picture (NASA data, free to use with credit), 40 km around the centre.
// 2. Terrain: Mapzen/AWS Terrain Tiles "terrarium" (open data on AWS, built from SRTM, ArcticDEM and national models), for the view north.
// 3. Places: OpenStreetMap through the Overpass API (ODbL), our own outdoor file (Lipas, CC BY 4.0) and a short list of well known spots.
// Nothing here runs per request: the tool reads the file.
import fs from "node:fs";
import { decodePng } from "./png.mjs";

const UA = "findland.app/0.1 (https://findland.app; travel connector for Rovaniemi; build script)";
const C = { lat: 66.5, lng: 25.73 };
const R_KM = 40;
const KM_LAT = 111.2;
const kmLng = (lat) => 111.32 * Math.cos((lat * Math.PI) / 180);
const bbox = { s: C.lat - R_KM / KM_LAT, n: C.lat + (R_KM + 15) / KM_LAT, w: C.lng - (R_KM + 15) / kmLng(C.lat), e: C.lng + (R_KM + 15) / kmLng(C.lat) };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, opts = {}) {
  for (let i = 0; i < 3; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, ...opts.headers }, signal: AbortSignal.timeout(60000), ...opts });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    await sleep(2000 * (i + 1));
  }
  throw new Error(`failed ${url}`);
}

// ---- Web mercator tiles
const tileX = (lng, z) => ((lng + 180) / 360) * 2 ** z;
const tileY = (lat, z) => ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z;

async function mosaic(z, urlOf, decodeTile) {
  const x0 = Math.floor(tileX(bbox.w, z)), x1 = Math.floor(tileX(bbox.e, z));
  const y0 = Math.floor(tileY(bbox.n, z)), y1 = Math.floor(tileY(bbox.s, z));
  const W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256;
  const out = new Float32Array(W * H);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const img = decodePng(await get(urlOf(z, tx, ty)));
    for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
      const i = (py * 256 + px) * 4;
      out[((ty - y0) * 256 + py) * W + (tx - x0) * 256 + px] = decodeTile(img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]);
    }
  }
  const at = (lat, lng) => {
    const px = Math.round((tileX(lng, z) - x0) * 256 - 0.5), py = Math.round((tileY(lat, z) - y0) * 256 - 0.5);
    return px < 0 || py < 0 || px >= W || py >= H ? null : out[py * W + px];
  };
  return { at, tiles: (x1 - x0 + 1) * (y1 - y0 + 1) };
}

// ---- 1. Night lights
const BG = 12; // the picture's dark background level
const lights = await mosaic(8, (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level${z}/${z}/${y}/${x}.png`, (r, g, b) => Math.max(0, Math.max(r, g, b) - BG));
console.log("night light tiles", lights.tiles);
const light = (lat, lng) => lights.at(lat, lng) ?? 0;
// mean light within radius km (sampled on a ring grid of 250 m)
function meanLight(lat, lng, rKm, sector) {
  let s = 0, n = 0;
  for (let dy = -rKm; dy <= rKm; dy += 0.5) for (let dx = -rKm; dx <= rKm; dx += 0.5) {
    const d = Math.hypot(dx, dy);
    if (d > rKm || d < (sector?.from ?? 0)) continue;
    if (sector) { const az = (Math.atan2(dx, dy) * 180) / Math.PI; if (Math.abs(az) > 45) continue; }
    s += light(lat + dy / KM_LAT, lng + dx / kmLng(lat)); n++;
  }
  return n ? s / n : 0;
}

// 2 km cells over +-40 km, kept as a digit grid 0..9 (0 dark, 9 bright) for the card's shading. Row 0 is the north edge.
const CELL = 2, N = (2 * R_KM) / CELL;
const digit = (v) => Math.min(9, Math.round(Math.log2(1 + Math.max(0, v - 6) / 3) * 1.45));
const rows = [];
for (let r = 0; r < N; r++) {
  let row = "";
  for (let c = 0; c < N; c++) {
    const lat = C.lat + (R_KM - (r + 0.5) * CELL) / KM_LAT, lng = C.lng + (-R_KM + (c + 0.5) * CELL) / kmLng(C.lat);
    row += digit(meanLight(lat, lng, 1));
  }
  rows.push(row);
}

// ---- 2. Terrain
const dem = await mosaic(10, (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, (r, g, b) => r * 256 + g + b / 256 - 32768);
console.log("terrain tiles", dem.tiles);
const R_EARTH = 6371000;
function horizonNorth(lat, lng) {
  const h0 = dem.at(lat, lng);
  if (h0 === null) return null;
  const rays = [];
  for (let az = -40; az <= 40; az += 10) {
    let best = -90;
    for (let d = 150; d <= 15000; d += d < 2000 ? 150 : 400) {
      const a = (az * Math.PI) / 180;
      const h = dem.at(lat + (d * Math.cos(a)) / 1000 / KM_LAT, lng + (d * Math.sin(a)) / 1000 / kmLng(lat));
      if (h === null) break;
      const ang = (Math.atan2(h - h0 - (d * d) / (2 * R_EARTH) * 0.87, d) * 180) / Math.PI;
      if (ang > best) best = ang;
    }
    rays.push(best);
  }
  return { elevationM: Math.round(h0), meanDeg: +(rays.reduce((a, b) => a + b, 0) / rays.length).toFixed(1), maxDeg: +Math.max(...rays).toFixed(1) };
}

// ---- 3. Candidate places
const km = (a, b) => Math.hypot((a.lat - b.lat) * KM_LAT, (a.lng - b.lng) * kmLng((a.lat + b.lat) / 2));
const cands = [];
const add = (p) => { if (km(p, C) <= R_KM) cands.push(p); };

// The public Overpass servers refuse automated use today, so the places come from the OpenStreetMap extract our town builder
// (osm1) already read on 3 December 2026: data/osm/rovaniemi-osm-2026-12-03.json. It holds few open places; the answer says so.
const osm = JSON.parse(fs.readFileSync("data/osm/rovaniemi-osm-2026-12-03.json", "utf8"));
const readAt = "2026-12-03T00:00:00.000Z";
const kindOf = (t) => t.tourism === "viewpoint" ? "viewpoint" : t.natural === "peak" ? "hilltop" : t.amenity === "shelter" || t.tourism === "wilderness_hut" || t.leisure === "firepit" ? "shelter" : t.leisure === "bird_hide" || (t.man_made === "tower" && /observation|viewing/.test(`${t["tower:type"]} ${t["tower:construction"]} ${t.name}`)) ? "tower" : t.tourism === "camp_site" ? "camp site" : t.tourism === "picnic_site" ? "picnic site" : null;
for (const e of osm.elements) {
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
  if (lat === undefined) continue;
  const t = e.tags ?? {};
  const kind = kindOf(t);
  if (!kind) continue;
  const name = t.name ?? t["name:en"] ?? ({ viewpoint: "Viewpoint", shelter: "Open shelter", tower: "Observation tower", "picnic site": "Picnic site", "camp site": "Camp site" }[kind] ?? "Open place");
  add({ id: `osm-${e.type[0]}${e.id}`, name, kind, lat: +lat.toFixed(5), lng: +lng.toFixed(5), source: "OpenStreetMap contributors (ODbL)", sourceUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`, readAt });
}
console.log("osm candidates", cands.length);

// our outdoor file: shelters, towers, beach, sledding hill
const outdoor = JSON.parse(fs.readFileSync("data/towns/rovaniemi.outdoor.json", "utf8"));
for (const p of outdoor.places) {
  const kind = /Lean-to/.test(p.type) ? "shelter" : /tower/.test(p.type) ? "tower" : /beach|Swimming/.test(p.type) ? "lake shore" : null;
  if (kind && p.lat && p.lng) add({ id: p.id, name: p.name, kind, lat: p.lat, lng: p.lng, source: "Lipas, University of Jyväskylä (CC BY 4.0)", sourceUrl: p.sourceUrl, readAt: p.readAt });
}
// well known spots (named in local_tips and the town's own pages). Position from OpenStreetMap.
const KNOWN = [
  { id: "known-ounasvaara", name: "Ounasvaara, by the ski centre on top of the hill", kind: "hilltop", lat: 66.5076, lng: 25.787, famous: "the town's own hill" },
  { id: "known-santa-claus-village", name: "Santa Claus Village", kind: "village", lat: 66.5436, lng: 25.8455, famous: "the Arctic Circle village, lit up" },
  { id: "known-arktikum", name: "Arktikum, on the Ounasjoki river", kind: "river shore", lat: 66.5076, lng: 25.7255, famous: "river view, in the city lights" },
];
for (const k of KNOWN) add({ ...k, source: "Findland list of well known spots, position checked on OpenStreetMap", sourceUrl: "https://www.openstreetmap.org/#map=14/" + k.lat + "/" + k.lng, readAt });

// merge near duplicates (within 600 m): keep the first
const kept = [];
for (const c of cands) if (!kept.some((k) => km(k, c) < 0.6)) kept.push(c);

const places = [];
for (const c of kept) {
  const view = horizonNorth(c.lat, c.lng);
  places.push({
    ...c,
    kmFromCentre: +km(c, C).toFixed(1),
    lightHere: +light(c.lat, c.lng).toFixed(1),
    lightAround3km: +meanLight(c.lat, c.lng, 3).toFixed(1),
    lightNorth: +meanLight(c.lat, c.lng, 12, { from: 1.5 }).toFixed(1),
    view,
  });
}
console.log("places", places.length);

// Places a traveller may start from, by name: hotels, chalets, resorts and sights from the same extract, plus the station and the airport.
const starts = [];
for (const e of osm.elements) {
  const t = e.tags ?? {};
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
  if (lat === undefined || !t.name) continue;
  if (/^(hotel|chalet|resort|hostel|guest_house|motel|apartment|attraction|museum|camp_site|theme_park)$/.test(t.tourism ?? "") || t.leisure === "resort" || /railway station/i.test(t.name))
    starts.push({ name: t.name, lat: +lat.toFixed(5), lng: +lng.toFixed(5), kind: t.tourism ?? t.leisure ?? "place", sourceUrl: `https://www.openstreetmap.org/${e.type}/${e.id}` });
}
for (const k of KNOWN) starts.push({ id: k.id, name: k.name, lat: k.lat, lng: k.lng, kind: "sight", sourceUrl: "https://www.openstreetmap.org/#map=14/" + k.lat + "/" + k.lng });
starts.push({ name: "Rovaniemi Airport", lat: 66.5648, lng: 25.8305, kind: "airport", sourceUrl: "https://www.finavia.fi/en/airports/rovaniemi-airport", approx: true });
starts.push({ name: "Lordi's Square, city centre", lat: 66.5025, lng: 25.7304, kind: "centre", sourceUrl: "https://www.openstreetmap.org/#map=17/66.5025/25.7304", approx: true });

fs.mkdirSync("data/spot", { recursive: true });
fs.writeFileSync("data/spot/rovaniemi.spot.json", JSON.stringify({
  town: "Rovaniemi",
  centre: C,
  builtAt: readAt,
  sources: {
    darkness: { source: "NASA GIBS, VIIRS Black Marble night lights (2016 composite picture)", sourceUrl: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png", licence: "NASA open data, no restrictions, credit NASA GIBS and the VIIRS Black Marble team (https://www.earthdata.nasa.gov/engage/open-data-services-software-policies)", what: "A picture of night lights, not a calibrated radiance: only the order of brightness is used" },
    terrain: { source: "Terrain Tiles on AWS (Mapzen), terrarium, zoom 10, about 60 m a pixel", sourceUrl: "https://registry.opendata.aws/terrain-tiles/", licence: "open data on AWS; built from SRTM, ArcticDEM and national models, attribution in https://github.com/tilezen/joerd/blob/master/docs/attribution.md", what: "Ground height only: trees and buildings are not in it" },
    places: [
      { source: "OpenStreetMap contributors", sourceUrl: "https://www.openstreetmap.org/copyright", licence: "ODbL 1.0" },
      { source: "Lipas, University of Jyväskylä", sourceUrl: "https://www.lipas.fi", licence: "CC BY 4.0" },
    ],
  },
  grid: { cellKm: CELL, cells: N, halfWidthKm: R_KM, rowOrder: "north to south, west to east", scale: "0 dark to 9 bright, log scale of the night light picture", rows },
  starts,
  places,
}));
console.log("written", fs.statSync("data/spot/rovaniemi.spot.json").size, "bytes");
