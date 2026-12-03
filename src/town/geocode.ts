const USER_AGENT = "findland-town-builder/0.1 (hackathon demo; map of local businesses)";
const TIMEOUT_MS = 10_000;

let last = 0;
let queue: Promise<unknown> = Promise.resolve();

export type Point = { lat: number; lng: number };

/** Nominatim allows 1 request per second: every call waits its turn in one queue. */
function nominatim(params: Record<string, string>): Promise<Point | null> {
  const run = async (): Promise<Point | null> => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const url = new URL("https://nominatim.openstreetmap.org/search");
    for (const [k, v] of Object.entries({ format: "jsonv2", limit: "1", countrycodes: "fi", ...params })) {
      url.searchParams.set(k, v);
    }
    const started = performance.now();
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as { lat: string; lon: string }[];
      console.log(`[nominatim] search "${params.q}" ${Math.round(performance.now() - started)}ms ok ${rows.length} found`);
      return rows[0] ? { lat: Number(rows[0].lat), lng: Number(rows[0].lon) } : null;
    } catch (err) {
      console.log(`[nominatim] search "${params.q}" ${Math.round(performance.now() - started)}ms error ${(err as Error).message}`);
      return null;
    }
  };
  const next = queue.then(run, run);
  queue = next;
  return next;
}

export function geocodeTown(town: string): Promise<Point | null> {
  return nominatim({ q: `${town}, Finland` });
}

/** About 25 km around the centre, so a name that also exists in another town is not placed there. */
function box(c: Point): string {
  const d = 0.25;
  return `${c.lng - d * 2},${c.lat + d},${c.lng + d * 2},${c.lat - d}`;
}

export async function geocodePlace(queries: string[], centre: Point): Promise<Point | null> {
  for (const q of queries) {
    const hit = await nominatim({ q, viewbox: box(centre), bounded: "1" });
    if (hit) return hit;
  }
  return null;
}

/** A stable spot within about 1.5 km of the centre, so doors without an address do not sit on one point. */
export function nearCentre(id: string, centre: Point): Point {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const angle = (((h >>> 0) % 3600) / 3600) * 2 * Math.PI;
  const r = 0.004 + (((h >>> 12) % 1000) / 1000) * 0.01;
  return { lat: centre.lat + r * Math.sin(angle), lng: centre.lng + r * 2 * Math.cos(angle) };
}
