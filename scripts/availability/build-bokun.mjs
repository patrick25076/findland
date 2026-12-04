// Builds data/availability/rovaniemi.bokun.json: for each operator that sells through a Bokun widget, the
// tours it runs itself (id, title, list price, duration). Reads the same public search the operator's product
// list widget runs. Read only, one call every 2 seconds. Operators already in the file are skipped.
// node scripts/availability/build-bokun.mjs [door id ...]
import { readFile, writeFile, mkdir } from "node:fs/promises";

// Channel ids come from engine1's file (data/towns/rovaniemi.engines.json): the address of the Bokun widget
// on each operator's own pages, with the tour ids seen there.
const engines = JSON.parse(await readFile("data/towns/rovaniemi.engines.json", "utf8")).doors;
const only = process.argv.slice(2);
// Where engine1's file has no id, scripts/availability/find-ids.mjs may have found one on the operator's own pages.
const found = await readFile("data/availability/rovaniemi.found-ids.json", "utf8").then((t) => JSON.parse(t).doors, () => ({}));
const OPERATORS = [
  ...Object.entries(engines)
    .filter(([, d]) => d.engine === "bokun" && d.ids?.channelUuid)
    .map(([doorId, d]) => ({ doorId, name: d.name, site: new URL(d.website).hostname.replace(/^www\./, ""), channel: d.ids.channelUuid, seenOn: d.sourceUrl, activityIds: d.ids.activityIds ?? [] })),
  ...Object.entries(found)
    .filter(([id, d]) => d.bokunChannels?.length === 1 && !d.leftOut && !engines[id]?.ids?.channelUuid)
    .map(([doorId, d]) => ({ doorId, name: d.name, site: new URL(d.website).hostname.replace(/^www\./, ""), channel: d.bokunChannels[0], seenOn: d.sourceUrl, activityIds: d.bokunActivities ?? [] })),
].filter((op) => only.length === 0 || only.includes(op.doorId));

const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)", "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const outPath = "data/availability/rovaniemi.bokun.json";
await mkdir("data/availability", { recursive: true });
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

const words = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
for (const op of OPERATORS) {
  if (out.operators[op.doorId] && !only.length) continue;
  try {
    const items = [];
    for (let page = 1; page <= 8; page++) {
      const j = await search(op.channel, page);
      items.push(...(j.items ?? []));
      await sleep(2000);
      if (items.length >= j.totalHits || !(j.items ?? []).length) break;
    }
    // A channel also resells other companies' tours. Which seller is this business? In order: the seller of the
    // tours shown on its own pages, a seller with its name, or the only seller there is. Otherwise it is left out.
    const sellers = new Map();
    for (const i of items) sellers.set(i.vendor?.id, (sellers.get(i.vendor?.id) ?? 0) + 1);
    const shown = items.find((i) => op.activityIds.includes(String(i.id)));
    const named = items.find(
      (i) => i.vendor?.title && words(op.name).length > 3 && (words(i.vendor.title).includes(words(op.name).slice(0, 8)) || words(op.name).includes(words(i.vendor.title).slice(0, 8))),
    );
    const vendorId = shown?.vendor?.id ?? named?.vendor?.id ?? (sellers.size === 1 ? [...sellers.keys()][0] : undefined);
    if (vendorId === undefined && op.activityIds.length) {
      // The channel's list does not show them, but the business's own pages do: read exactly those tours.
      const products = [];
      let vendor;
      for (const id of op.activityIds.slice(0, 12)) {
        const res = await fetch(`https://widgets.bokun.io/widgets/${op.channel}/activity/${id}?availabilityRequired=1&currency=EUR&lang=en_GB`, { headers, signal: AbortSignal.timeout(20000) });
        console.log(`bokun tour ${id} ${res.status}`);
        await sleep(2000);
        const a = res.ok ? (await res.json()).activity : null;
        if (!a?.title) continue;
        vendor ??= a.vendor;
        products.push({ id: Number(a.id), title: String(a.title).trim(), fromPrice: null, duration: a.durationText || null });
      }
      if (products.length) {
        out.operators[op.doorId] = { doorId: op.doorId, name: op.name, site: op.site, system: "bokun", channel: op.channel, channelSeenOn: op.seenOn, vendorId: vendor?.id ?? 0, vendorName: vendor?.title, sellerTiedBy: "tours on its own page, read one by one", readAt: new Date().toISOString(), products };
        console.log(`${op.doorId} ${op.name}: ${products.length} tours shown on its own pages`);
        out.builtAt = new Date().toISOString();
        await writeFile(outPath, JSON.stringify(out, null, 1));
        continue;
      }
    }
    if (vendorId === undefined) {
      console.log(`LEFT OUT ${op.doorId} ${op.name}: ${items.length} tours from ${sellers.size} sellers, none tied to the business`);
      continue;
    }
    const own = items.filter((i) => i.vendor?.id === vendorId);
    out.operators[op.doorId] = {
      doorId: op.doorId,
      name: op.name,
      site: op.site,
      system: "bokun",
      channel: op.channel,
      channelSeenOn: op.seenOn,
      vendorId,
      vendorName: own[0]?.vendor?.title,
      sellerTiedBy: shown ? "tour on its own page" : named ? "name" : "only seller",
      readAt: new Date().toISOString(),
      products: own.map((i) => ({ id: Number(i.id), title: String(i.title).trim(), fromPrice: i.price ?? null, duration: i.durationText || null })),
    };
    console.log(`${op.doorId} ${op.name}: seller ${own[0]?.vendor?.title} (${out.operators[op.doorId].sellerTiedBy}), ${own.length} of ${items.length} tours`);
    out.builtAt = new Date().toISOString();
    await writeFile(outPath, JSON.stringify(out, null, 1));
  } catch (e) {
    console.log(`FAILED ${op.doorId}: ${e.message}`);
  }
}
