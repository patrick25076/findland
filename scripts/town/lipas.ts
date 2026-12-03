// pnpm town:lipas rovaniemi
// Reads the public outdoor places of one town from Lipas (api.lipas.fi v2, CC BY 4.0, no key) and writes
// data/towns/<town>.outdoor.json. Information only: kind "outdoor", never a business, never bookable.
// Kept: active sites of the outdoor types below, with a name and coordinates, not owned by a company or private person.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { OutdoorFileSchema, type OutdoorPlace } from "@/outdoor/outdoor";

const TOWNS: Record<string, { name: string; cityCode: number }> = { rovaniemi: { name: "Rovaniemi", cityCode: 698 } };

// Lipas type codes that are public outdoor places a visitor can use. Left out: ball fields, school yards,
// indoor halls, shooting ranges, motor sports, equestrian fields, golf and downhill resorts (businesses),
// unofficial snowmobile routes.
const OUTDOOR = new Set([
  106, 204, 301, 1160, 1180, 1190, 1520, 1530, 3220, 3230, 3240, 4401, 4402, 4403, 4404, 4405, 4411, 4412, 4421, 4630, 4710,
]);
const NOT_PUBLIC = new Set(["company-ltd", "private"]);

const API = "https://api.lipas.fi/v2";

async function get(url: string): Promise<unknown> {
  const started = Date.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: "application/json" } });
  console.log(`lipas ${url.replace(API, "")} ${Date.now() - started}ms ${res.ok ? "ok" : `error HTTP ${res.status}`}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const Category = z.object({ "type-code": z.number(), name: z.object({ en: z.string().optional(), fi: z.string() }) });
const Site = z.object({
  "lipas-id": z.number(),
  name: z.string().optional(),
  status: z.string(),
  owner: z.string().optional(),
  www: z.string().optional(),
  "phone-number": z.string().optional(),
  type: z.object({ "type-code": z.number() }),
  properties: z.record(z.string(), z.unknown()).optional(),
  location: z.object({
    address: z.string().optional(),
    geometries: z.object({
      features: z.array(z.object({ geometry: z.object({ type: z.string(), coordinates: z.unknown() }) })),
    }),
  }),
});
const Page = z.object({ items: z.array(z.unknown()), pagination: z.object({ "total-pages": z.number() }).partial().optional() });

// The first point of a point, line or polygon: where a route starts.
function firstPoint(c: unknown): [number, number] | null {
  let x: unknown = c;
  while (Array.isArray(x) && Array.isArray(x[0])) x = x[0];
  return Array.isArray(x) && typeof x[0] === "number" && typeof x[1] === "number" ? [x[0], x[1]] : null;
}

async function main() {
  const slug = (process.argv[2] ?? "rovaniemi").toLowerCase();
  const town = TOWNS[slug];
  if (!town) throw new Error(`unknown town ${slug}`);
  const readAt = new Date().toISOString();

  const cats = z.array(Category).parse(await get(`${API}/sports-site-categories`));
  const typeName = new Map(cats.map((c) => [c["type-code"], (c.name.en ?? c.name.fi).trim()]));

  const raw: unknown[] = [];
  for (let page = 1; page <= 20; page++) {
    const p = Page.parse(await get(`${API}/sports-sites?city-codes=${town.cityCode}&page-size=100&page=${page}`));
    raw.push(...p.items);
    if (p.items.length < 100) break;
  }

  const left = { notActive: 0, notOutdoor: 0, notPublic: 0, noName: 0, noPoint: 0, bad: 0 };
  const places: OutdoorPlace[] = [];
  for (const r of raw) {
    const s = Site.safeParse(r);
    if (!s.success) { left.bad++; continue; }
    const site = s.data;
    if (site.status !== "active") { left.notActive++; continue; }
    if (!OUTDOOR.has(site.type["type-code"])) { left.notOutdoor++; continue; }
    if (site.owner && NOT_PUBLIC.has(site.owner)) { left.notPublic++; continue; }
    const name = site.name?.trim();
    if (!name) { left.noName++; continue; }
    const pt = firstPoint(site.location.geometries.features[0]?.geometry.coordinates);
    if (!pt) { left.noPoint++; continue; }
    const props = site.properties ?? {};
    const len = typeof props["route-length-km"] === "number" ? (props["route-length-km"] as number) : undefined;
    const litKm = typeof props["lit-route-length-km"] === "number" ? (props["lit-route-length-km"] as number) : undefined;
    const www = site.www?.trim();
    places.push({
      id: `lipas-${site["lipas-id"]}`,
      name,
      kind: "outdoor",
      type: typeName.get(site.type["type-code"]) ?? String(site.type["type-code"]),
      typeCode: site.type["type-code"],
      lat: Math.round(pt[1] * 1e7) / 1e7,
      lng: Math.round(pt[0] * 1e7) / 1e7,
      address: site.location.address?.trim() || undefined,
      website: www ? (/^https?:\/\//.test(www) ? www : `https://${www}`) : undefined,
      phone: site["phone-number"]?.trim() || undefined,
      lengthKm: len,
      lit: litKm !== undefined ? litKm > 0 : typeof props["lighting?"] === "boolean" ? (props["lighting?"] as boolean) : undefined,
      bookable: false,
      source: "lipas",
      sourceUrl: `${API}/sports-sites/${site["lipas-id"]}`,
      readAt,
    });
  }
  places.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));

  const file = OutdoorFileSchema.parse({
    town: town.name,
    source: "Lipas, the national register of sports and outdoor facilities (University of Jyväskylä), https://www.lipas.fi",
    licence: "CC BY 4.0",
    builtAt: readAt,
    places,
  });
  const out = path.join(process.cwd(), "data", "towns", `${slug}.outdoor.json`);
  await writeFile(out, `${JSON.stringify(file, null, 1)}\n`);

  const byType: Record<string, number> = {};
  for (const p of places) byType[p.type] = (byType[p.type] ?? 0) + 1;
  console.log(`read ${raw.length} Lipas sites, kept ${places.length} outdoor places, left out`, left);
  console.log(byType);
  console.log(`wrote ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
