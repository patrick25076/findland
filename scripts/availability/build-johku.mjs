// Builds data/availability/rovaniemi.johku.json: for each operator whose shop runs on Johku, the things it
// sells by the hour (tours, visits, saunas) with the id its own booking calendar uses.
// Reads the shop's public pages and the one calendar address the product page itself calls. Read only, GET,
// one request every 2 seconds.
// node scripts/availability/build-johku.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";

const engines = JSON.parse(await readFile("data/towns/rovaniemi.engines.json", "utf8")).doors;
const doors = Object.entries(engines).filter(([, d]) => d.engine === "johku");
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => {
  const t = Date.now();
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000), redirect: "follow" });
    const text = await res.text();
    console.log(`johku GET ${url} ${Date.now() - t}ms ${res.status}`);
    await sleep(2000);
    return res.ok ? text : "";
  } catch (e) {
    console.log(`johku GET ${url} ${Date.now() - t}ms error ${e.message}`);
    await sleep(2000);
    return "";
  }
};
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const productLinks = (html) => {
  const found = new Map();
  for (const m of html.matchAll(/<a [^>]*class="[^"]*js-grid-product[^"]*"[^>]*href="(\/en_US\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const price = m[2].match(/€\s?([\d.,]+)/)?.[1];
    found.set(m[1], price ? Number(price.replace(/,/g, "")) : null);
  }
  return found;
};

const outPath = "data/availability/rovaniemi.johku.json";
await mkdir("data/availability", { recursive: true });
const out = { builtAt: new Date().toISOString(), operators: {} };
const month = new Date().toISOString().slice(0, 8) + "01";

for (const [doorId, d] of doors) {
  const shopUrl = d.ids?.shop && /\.johku\.com$/.test(new URL(d.ids.shop).hostname) && !/^app\./.test(new URL(d.ids.shop).hostname) ? d.ids.shop : null;
  if (!shopUrl) {
    console.log(`LEFT OUT ${doorId} ${d.name}: no shop address of its own on johku.com (${JSON.stringify(d.ids)})`);
    continue;
  }
  const origin = new URL(shopUrl).origin;
  const shop = new URL(shopUrl).hostname.split(".")[0];
  const home = await get(`${origin}/en_US`);
  const links = productLinks(home);
  // One level of category pages: the home page shows only some products.
  const categories = [...new Set([...home.matchAll(/href="(\/en_US\/[a-z0-9-]+)"/g)].map((m) => m[1]))].filter((c) => !/\/(info|search)/.test(c) && !links.has(c)).slice(0, 6);
  for (const c of categories) for (const [href, price] of productLinks(await get(origin + c))) if (!links.has(href)) links.set(href, price);

  const products = [];
  const seen = new Set();
  for (const [href, fromPrice] of [...links].slice(0, 30)) {
    const canonical = href.split("/").pop();
    const page = await get(origin + href);
    const id = page.match(new RegExp(`"product","${canonical.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}","(\\d+)",\\{"id":`))?.[1];
    const title = text(page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "").split(" - ")[0];
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    // The calendar address the product page itself calls. Only things sold by the hour answer it with a list of days.
    const cal = await get(`${origin}/api/${shop}/products/${id}/availabledates/${month}.json?field=hourlyfrom&count=2&resource_count=1&mode=hours&required_resources&extra=0`);
    let hourly = false;
    try {
      hourly = Array.isArray(JSON.parse(cal));
    } catch {}
    if (!hourly) {
      console.log(`  skipped ${title}: not sold by the hour`);
      continue;
    }
    products.push({ id: Number(id), title, fromPrice, duration: null, path: href });
  }
  if (!products.length) {
    console.log(`LEFT OUT ${doorId} ${d.name}: nothing sold by the hour found`);
    continue;
  }
  out.operators[doorId] = { doorId, name: d.name, site: new URL(d.website).hostname.replace(/^www\./, ""), system: "johku", shop, origin, channelSeenOn: `${origin}/en_US`, readAt: new Date().toISOString(), products };
  console.log(`${doorId} ${d.name}: ${shop}, ${products.length} products`);
}
await writeFile(outPath, JSON.stringify(out, null, 1));
console.log(`wrote ${outPath}: ${Object.keys(out.operators).length} operators`);
