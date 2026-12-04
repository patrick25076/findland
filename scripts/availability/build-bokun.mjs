// Builds data/availability/rovaniemi.bokun.json: for each operator that sells through a Bokun widget, the
// tours it runs itself (id, title, list price, duration). Reads the same public search the operator's product
// list widget runs. Read only, one call every 2 seconds.
// node scripts/availability/build-bokun.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";

// Channel ids as printed in each operator's own page source (the address of its Bokun widget), 4 December 2026.
const OPERATORS = [
  { site: "beyondarctic.com", channel: "05c75c5d-031d-4c35-9577-3fc9b5360573", seenOn: "https://beyondarctic.com" },
  { site: "sunnysafari.fi", channel: "55074cab-228d-4d58-9339-f6357ea6380b", seenOn: "https://sunnysafari.fi" },
  { site: "yoganature.fi", channel: "c2421520-eaf9-4e7d-942e-b1f742e50aaa", seenOn: "https://yoganature.fi" },
  // auroraemotion.com (channel ad40552e-df2d-4be1-bff0-3252edef3166) is left out: its channel sells Safartica Oy's
  // tours across Lapland, and we could not tie the seller to the business by name.
  { site: "porofarmi.fi", channel: "67527ba8-cbc5-473a-88f6-7c1f42cc6142", seenOn: "https://porofarmi.fi" },
  { site: "snowride-lapland.com", channel: "58689a08-8633-4b88-87b1-f8c37497652d", seenOn: "https://snowride-lapland.com" },
  ...JSON.parse(process.env.MORE_OPERATORS ?? "[]"),
];

const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const built = JSON.parse(await readFile("data/towns/rovaniemi.tours.built.json", "utf8")).sites;
const outPath = "data/availability/rovaniemi.bokun.json";
const out = await readFile(outPath, "utf8").then(JSON.parse, () => ({ operators: {} }));

async function search(channel, page) {
  const t = Date.now();
  const res = await fetch(`https://widgets.bokun.io/widgets/${channel}/search?currency=EUR&lang=en_GB`, {
    method: "POST",
    headers,
    body: JSON.stringify({ textFilter: { text: "", wildcard: true }, page, pageSize: 100, sortOrder: "ASC", sortField: "BEST_SELLING_GLOBAL" }),
    signal: AbortSignal.timeout(20000),
  });
  console.log(`bokun search ${channel.slice(0, 8)} page ${page} ${Date.now() - t}ms ${res.status}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

for (const op of OPERATORS) {
  const door = built[op.site]?.profile;
  if (!door) {
    console.log(`skip ${op.site}: not in the town file`);
    continue;
  }
  const items = [];
  for (let page = 1; page <= 8; page++) {
    const j = await search(op.channel, page);
    items.push(...(j.items ?? []));
    await sleep(2000);
    if (items.length >= j.totalHits || !(j.items ?? []).length) break;
  }
  // A channel also resells other companies' tours. The operator's own vendor is the one that has the most tours here.
  const count = new Map();
  for (const i of items) count.set(i.vendor?.id, (count.get(i.vendor?.id) ?? 0) + 1);
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const named = items.find((i) => i.vendor?.title && (words(i.vendor.title).includes(words(door.name).slice(0, 8)) || words(door.name).includes(words(i.vendor.title).slice(0, 8))));
  const vendorId = named?.vendor.id ?? [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const own = items.filter((i) => i.vendor?.id === vendorId);
  out.operators[door.id] = {
    doorId: door.id,
    name: door.name,
    site: op.site,
    system: "bokun",
    channel: op.channel,
    channelSeenOn: op.seenOn,
    vendorId,
    vendorName: own[0]?.vendor?.title,
    vendorMatchedByName: Boolean(named),
    readAt: new Date().toISOString(),
    products: own.map((i) => ({ id: Number(i.id), title: String(i.title).trim(), fromPrice: i.price ?? null, duration: i.durationText || null })),
  };
  console.log(`${door.id}: vendor ${vendorId} ${own[0]?.vendor?.title} (${named ? "by name" : "by count"}), ${own.length} of ${items.length} tours`);
}
out.builtAt = new Date().toISOString();
await mkdir("data/availability", { recursive: true });
await writeFile(outPath, JSON.stringify(out, null, 1));
