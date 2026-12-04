import { spotData } from "@/spot/data";
import { CENTRE, km, kmLng } from "@/spot/geo";

// A picture for aurora_spot: the person, up to three places and a line to the first, over the night light shading.
// Drawn here from our own grid: no map tile server is called. Only rounded positions come in the address (the tool rounds them).
// Night lights: NASA GIBS VIIRS Black Marble. Places: OpenStreetMap contributors (ODbL), Lipas (CC BY 4.0).

const num = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const pair = (s: string | null) => {
  const [a, b] = (s ?? "").split(",").map(num);
  return a !== null && b !== null && a !== undefined && b !== undefined && a > 55 && a < 72 && b > 15 && b < 35 ? { lat: a, lng: b } : null;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// 0 dark to 9 bright: dark blue to warm orange
const SHADE = ["#0b1530", "#0e1b3a", "#12234a", "#1a2c55", "#2a3560", "#443d63", "#6b4a60", "#94585a", "#c0694f", "#e88a3c"];

export async function GET(req: Request) {
  const u = new URL(req.url);
  const you = pair(u.searchParams.get("o"));
  const places = (u.searchParams.get("p") ?? "")
    .split(";")
    .slice(0, 3)
    .flatMap((s) => {
      const p = pair(s);
      return p ? [p] : [];
    });
  if (!you || places.length === 0) return new Response("o=lat,lng and p=lat,lng;lat,lng needed", { status: 400 });

  const data = await spotData();
  const pts = [you, ...places];
  // Square view in km around the middle of the points, at least 12 km wide, at most the 40 km grid
  const mid = { lat: (Math.min(...pts.map((p) => p.lat)) + Math.max(...pts.map((p) => p.lat))) / 2, lng: (Math.min(...pts.map((p) => p.lng)) + Math.max(...pts.map((p) => p.lng))) / 2 };
  const reach = Math.max(...pts.map((p) => Math.max(Math.abs(p.lat - mid.lat) * 111.2, Math.abs(p.lng - mid.lng) * kmLng(mid.lat))));
  const half = Math.min(40, Math.max(6, reach * 1.35 + 1.5));
  const W = 640;
  const k = W / (2 * half);
  const X = (p: { lat: number; lng: number }) => W / 2 + (p.lng - mid.lng) * kmLng(mid.lat) * k;
  const Y = (p: { lat: number; lng: number }) => W / 2 - (p.lat - mid.lat) * 111.2 * k;

  const g = data.grid;
  const cells: string[] = [];
  for (let r = 0; r < g.cells; r++)
    for (let c = 0; c < g.cells; c++) {
      const d = Number(g.rows[r][c]);
      const centre = { lat: CENTRE.lat + (g.halfWidthKm - (r + 0.5) * g.cellKm) / 111.2, lng: CENTRE.lng + (-g.halfWidthKm + (c + 0.5) * g.cellKm) / kmLng(CENTRE.lat) };
      const x = X(centre) - (g.cellKm * k) / 2, y = Y(centre) - (g.cellKm * k) / 2;
      if (x > W || y > W || x + g.cellKm * k < 0 || y + g.cellKm * k < 0) continue;
      cells.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(g.cellKm * k + 0.6).toFixed(1)}" height="${(g.cellKm * k + 0.6).toFixed(1)}" fill="${SHADE[d] ?? SHADE[0]}"/>`);
    }

  const ringKm = half > 20 ? 10 : half > 10 ? 5 : 2;
  const rings: string[] = [];
  for (let r = ringKm; r < half * 1.4; r += ringKm)
    rings.push(`<circle cx="${X(you).toFixed(1)}" cy="${Y(you).toFixed(1)}" r="${(r * k).toFixed(1)}" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-dasharray="3 5"/><text x="${(X(you) + r * k + 3).toFixed(1)}" y="${(Y(you) - 3).toFixed(1)}" fill="#cfd8ff" fill-opacity="0.6" font-size="11" font-family="sans-serif">${r} km</text>`);

  const first = places[0];
  const line = `<line x1="${X(you).toFixed(1)}" y1="${Y(you).toFixed(1)}" x2="${X(first).toFixed(1)}" y2="${Y(first).toFixed(1)}" stroke="#7CFFB2" stroke-width="3" stroke-dasharray="8 6"/>`;
  const marks = places
    .map((p, i) => `<g><circle cx="${X(p).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="14" fill="${i === 0 ? "#7CFFB2" : "#ffffff"}" stroke="#0b1530" stroke-width="2"/><text x="${X(p).toFixed(1)}" y="${(Y(p) + 5).toFixed(1)}" text-anchor="middle" font-size="15" font-weight="700" font-family="sans-serif" fill="#0b1530">${i + 1}</text></g>`)
    .join("");
  const youMark = `<g><circle cx="${X(you).toFixed(1)}" cy="${Y(you).toFixed(1)}" r="9" fill="#4aa3ff" stroke="#fff" stroke-width="3"/><text x="${(X(you) + 14).toFixed(1)}" y="${(Y(you) + 5).toFixed(1)}" font-size="13" font-family="sans-serif" fill="#fff">you</text></g>`;
  const dist = km(you, first).toFixed(1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W + 28}" width="${W}" height="${W + 28}" role="img" aria-label="Map: you, ${places.length} places to see the northern lights, light pollution shading. Place 1 is ${dist} km away.">
<rect width="${W}" height="${W + 28}" fill="#0b1530"/>
${cells.join("")}
${rings.join("")}
${line}${marks}${youMark}
<text x="${W - 10}" y="22" text-anchor="end" font-size="14" font-family="sans-serif" fill="#ffffff">N ↑</text>
<rect y="${W}" width="${W}" height="28" fill="#060b1a"/>
<text x="10" y="${W + 18}" font-size="11" font-family="sans-serif" fill="#cfd8ff">Brighter = more light from towns. Night lights: NASA VIIRS Black Marble. Places: OpenStreetMap contributors, Lipas. findland.app</text>
</svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
