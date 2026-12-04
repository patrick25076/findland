// Read the named places around a Lapland town from OpenStreetMap (Overpass) and save them once in
// data/osm/<key>-osm-<date>.json. scripts/town/osm.ts reads that file.
// Run: pnpm dlx tsx scripts/lapland/fetch-osm.ts levi
// Data from OpenStreetMap contributors, ODbL.
import { writeFileSync } from "node:fs";
import { laplandTown } from "@/lapland/towns";

const t = laplandTown(process.argv[2]);
if (!t) {
  console.error("Usage: fetch-osm.ts <town key>");
  process.exit(1);
}
const around = `(around:${t.radius},${t.centre.lat},${t.centre.lng})`;
const keys = ["tourism", "amenity", "leisure", "shop", "office", "craft"];
const query =
  `[out:json][timeout:90];(` +
  keys.map((k) => `nwr["${k}"]["name"]${around};`).join("") +
  `);out center tags;`;

const hosts = ["https://lz4.overpass-api.de/api/interpreter", "https://z.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
async function main() {
  for (let attempt = 0; attempt < 30; attempt++) {
    const host = hosts[attempt % hosts.length];
    const started = performance.now();
    try {
      const res = await fetch(host, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "findland-lapland-read" },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(100_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as { elements: unknown[] };
      console.log(`[overpass] ${t!.key} ${Math.round(performance.now() - started)}ms ok ${j.elements.length} named places`);
      const out = `data/osm/${t!.key}-osm-${new Date().toISOString().slice(0, 10)}.json`;
      writeFileSync(out, JSON.stringify(j));
      console.log(`wrote ${out}`);
      return;
    } catch (e) {
      console.log(`[overpass] ${t!.key} ${Math.round(performance.now() - started)}ms error ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 6000));
    }
  }
  process.exit(1);
}
main();
