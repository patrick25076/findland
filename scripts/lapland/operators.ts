// Find the tour operators, stays, rentals and taxis of one Lapland town with Keenable search, then read each
// business's own website with the door builder (Keenable fetch with a schema). Every fact keeps its page.
// Run: ./node_modules/.bin/tsx --env-file-if-exists=.env.local scripts/lapland/operators.ts levi [--seed urls.txt]
// Writes data/lapland/<key>.sites.json (one entry per website host: the door, or why it was dropped).
// A rerun reads only the hosts not read yet. Real websites are read only: nothing is submitted.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import type { Door } from "@/contracts/door";
import { KeenableDoorBuilder } from "@/doors/keenable-door-builder";
import { search } from "@/keenable/client";
import { laplandTown } from "@/lapland/towns";
import { isOwnSite } from "@/town/build-town";

const key = process.argv[2];
const t = laplandTown(key);
if (!t) {
  console.error("Usage: operators.ts <town key> [--seed file]");
  process.exit(1);
}
const seedFile = process.argv.includes("--seed") ? process.argv[process.argv.indexOf("--seed") + 1] : undefined;

const NOT_A_BUSINESS_SITE = [
  "booknordics", "waug.com", "unclesamtours", "europaadventure", "winter-tours", "arcticgm", "haqqitours", "yllas.fi", "laplandnorth", "lapland.fi",
  "bestinlapland", "levitravelguide", "laplandhuskysafaris", "levi.fi", "visit", "nordicvisitor", "finland.fi", "wikipedia", "wikivoyage", "kittila.fi", "kolari.fi",
  "inari.fi", "sodankyla.fi", "pelkosenniemi.fi", "tornio.fi", "kemi.fi", "muonio.fi", "enontekio.fi", "utsjoki.fi", "salla.fi", "ranua.fi", "pello.fi", "posio.fi", "kemijarvi.fi",
  "lapinkansa", "retkikartta", "luontoon.fi", "nationalparks.fi", "metsa.fi", "kaleva", "yle.fi", "airbnb", "hostelworld", "kayak", "trip.com", "holidu", "novasol", "lomarengas", "lomaliitto", "tiketti", "toursbylocals", "regiojet", "skyscanner", "rome2rio", "traveloka",
];
const SKIP_HOST = (h: string) => NOT_A_BUSINESS_SITE.some((b) => h.includes(b));

const N = t.name;
const QUERIES = [
  `husky safari ${N}`, `snowmobile safari ${N}`, `reindeer farm visit ${N}`, `northern lights tour ${N}`, `ice fishing snowshoe fatbike tour ${N}`,
  `ski rental ${N}`, `taxi airport transfer ${N}`, `sauna ${N}`, `glass igloo cabins accommodation ${N}`, `${N} ${t.municipality} activities company Lapland`,
  `moottorikelkkasafari ${N}`, `majoitus mökit ${N}`,
];

const OUT = `data/lapland/${t.key}.sites.json`;
type Entry = { door?: Door; dropped?: string; foundBy: string[]; readAt: string };
const saved: Record<string, Entry> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const hostOf = (u: string) => new URL(u).hostname.toLowerCase().replace(/^www\./, "");

async function pool<T>(items: T[], size: number, work: (i: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) await work(items[next++]); }));
}

async function main() {
  mkdirSync("data/lapland", { recursive: true });
  const found = new Map<string, { url: string; by: string[] }>();
  const add = (url: string, by: string) => {
    try {
      const h = hostOf(url);
      if (SKIP_HOST(h) || !isOwnSite(url)) return;
      const e = found.get(h) ?? { url: new URL(url).origin, by: [] };
      e.by.push(by);
      found.set(h, e);
    } catch {}
  };
  if (seedFile) for (const u of readFileSync(seedFile, "utf8").split("\n").map((x) => x.trim()).filter(Boolean)) add(u, "seed");
  let searches = 0;
  await pool(QUERIES, 4, async (q) => {
    try {
      searches++;
      for (const r of await search(q, { maxResults: 10 })) add(r.url, q);
    } catch (e) {
      console.log(`search failed ${q}: ${(e as Error).message}`);
    }
  });
  const todo = [...found.entries()].filter(([h]) => !saved[h]);
  console.log(`${found.size} own sites found, ${todo.length} to read (${searches} searches)`);
  const builder = new KeenableDoorBuilder();
  const names = [t!.name, t!.municipality, ...t!.aliases].map((n) => n.toLowerCase());
  let fetched = 0;
  await pool(todo, 3, async ([h, e]) => {
    const readAt = new Date().toISOString();
    try {
      const door = await builder.buildFromSite(e.url);
      fetched++;
      const hay = [...door.facts.map((f) => f.value), ...door.offers.map((o) => o.name), door.name].join(" ").toLowerCase();
      const here = names.some((n) => hay.includes(n));
      const reachable = Boolean(door.phone || door.email);
      saved[h] = here && reachable ? { door, foundBy: e.by, readAt } : { dropped: !here ? `its pages do not mention ${t!.name} or ${t!.municipality}` : "no phone or email on its pages", foundBy: e.by, readAt };
    } catch (err) {
      saved[h] = { dropped: `could not read: ${(err as Error).message.slice(0, 120)}`, foundBy: e.by, readAt };
    }
    console.log(`${h}: ${saved[h].door ? "kept" : saved[h].dropped}`);
    writeFileSync(OUT, JSON.stringify(saved, null, 1) + "\n");
  });
  writeFileSync(OUT, JSON.stringify(saved, null, 1) + "\n");
  const kept = Object.values(saved).filter((e) => e.door).length;
  console.log(`${t!.key}: ${kept} kept of ${Object.keys(saved).length} sites; keenable calls this run: ${searches} searches + about ${fetched * 2} for pages`);
}
main();
