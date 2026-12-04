// Builds data/availability/rovaniemi.fareharbor.json: for each operator that sells through FareHarbor, the
// tours on its booking page (id, name). Reads the public list its own booking page loads. Read only, one call
// every 2 seconds, one call per company.
// node scripts/availability/build-fareharbor.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";

const engines = JSON.parse(await readFile("data/towns/rovaniemi.engines.json", "utf8")).doors;
// Where engine1's file has no id, scripts/availability/find-ids.mjs may have found one on the operator's own pages.
const found = await readFile("data/availability/rovaniemi.found-ids.json", "utf8").then((t) => JSON.parse(t).doors, () => ({}));
const doors = [
  ...Object.entries(engines).filter(([, d]) => d.engine === "fareharbor" && d.ids?.shortname),
  ...Object.entries(found)
    .filter(([id, d]) => d.fareharbor?.length === 1 && !engines[id]?.ids?.shortname)
    .map(([id, d]) => [id, { ...engines[id], name: d.name, website: d.website, sourceUrl: d.sourceUrl, ids: { shortname: d.fareharbor[0] } }]),
];
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", Accept: "application/json" };
const outPath = "data/availability/rovaniemi.fareharbor.json";
await mkdir("data/availability", { recursive: true });
const out = { builtAt: new Date().toISOString(), operators: {} };
const byCompany = new Map();

for (const [doorId, d] of doors) {
  const shortname = d.ids.shortname;
  if (!byCompany.has(shortname)) {
    const t = Date.now();
    try {
      const res = await fetch(`https://fareharbor.com/api/v1/companies/${shortname}/items/`, { headers, signal: AbortSignal.timeout(30000) });
      console.log(`fareharbor items ${shortname} ${Date.now() - t}ms ${res.status}`);
      const j = res.ok ? await res.json() : { items: [] };
      byCompany.set(
        shortname,
        (j.items ?? [])
          .filter((i) => !i.is_archived && !i.is_private && !i.is_retail)
          .map((i) => ({ id: i.pk, title: String(i.name).trim(), fromPrice: null, duration: null })),
      );
    } catch (e) {
      console.log(`FAILED ${shortname}: ${e.message}`);
      byCompany.set(shortname, []);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  const products = byCompany.get(shortname);
  if (!products.length) {
    console.log(`LEFT OUT ${doorId} ${d.name}: no tours listed`);
    continue;
  }
  out.operators[doorId] = {
    doorId,
    name: d.name,
    site: new URL(d.website).hostname.replace(/^www\./, ""),
    system: "fareharbor",
    shortname,
    channelSeenOn: d.sourceUrl,
    readAt: new Date().toISOString(),
    products,
  };
  console.log(`${doorId} ${d.name}: ${shortname}, ${products.length} tours`);
}
await writeFile(outPath, JSON.stringify(out, null, 1));
