// Finds the id of the booking widget on an operator's own website, for operators where engine1's file names the
// booking system but not the id (or names another shop system while the product pages embed Bokun).
// Reads the home page and up to 5 of its own tour or booking pages. GET only, one page every 2 seconds per site.
// Writes data/availability/rovaniemi.found-ids.json. The builders read it next to engine1's file.
// node scripts/availability/find-ids.mjs
import { readFile, writeFile } from "node:fs/promises";

const engines = JSON.parse(await readFile("data/towns/rovaniemi.engines.json", "utf8")).doors;
const live = new Set();
for (const s of ["bokun", "fareharbor", "johku"]) for (const d of Object.keys(JSON.parse(await readFile(`data/availability/rovaniemi.${s}.json`, "utf8")).operators)) live.add(d);
const hasIds = (d) => d.ids && (d.ids.channelUuid || d.ids.shortname || (d.ids.shop && !/app\.johku/.test(d.ids.shop)));
const targets = Object.entries(engines).filter(([id, d]) => !live.has(id) && d.website && ((["bokun", "fareharbor", "johku"].includes(d.engine) && !hasIds(d)) || d.engine === "woocommerce"));
const headers = { "User-Agent": "FindlandBot/0.1 (+https://findland.app; read only availability check)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000), redirect: "follow" });
    const t = res.ok ? await res.text() : "";
    await sleep(2000);
    return t;
  } catch {
    await sleep(2000);
    return "";
  }
};
const uniq = (xs) => [...new Set(xs)];
const find = (html) => ({
  bokunChannels: uniq([
    ...[...html.matchAll(/bookingChannelUUID=([0-9a-f]{8}-[0-9a-f-]{27})/gi)].map((m) => m[1]),
    ...[...html.matchAll(/online-sales\/([0-9a-f]{8}-[0-9a-f-]{27})\//gi)].map((m) => m[1]),
    ...[...html.matchAll(/bookingChannelId["']?\s*[:=]\s*["']([0-9a-f]{8}-[0-9a-f-]{27})/gi)].map((m) => m[1]),
  ]).map((x) => x.toLowerCase()),
  bokunActivities: uniq([...html.matchAll(/online-sales\/[0-9a-f-]{36}\/(?:experience|experience-calendar)\/(\d+)/gi)].map((m) => m[1])),
  fareharbor: uniq([...html.matchAll(/fareharbor\.com\/(?:embeds\/(?:book|script\/[a-z-]+|calendar)|api\/v1\/companies)\/([a-z0-9-]+)\//gi)].map((m) => m[1].toLowerCase())),
  johku: uniq([...html.matchAll(/https?:\/\/([a-z0-9-]+)\.johku\.com/gi)].map((m) => m[1].toLowerCase())).filter((x) => !["app", "cdn", "analytics", "www"].includes(x)),
});

const out = { builtAt: new Date().toISOString(), doors: {} };
console.log(`${targets.length} websites to read`);
for (const [doorId, d] of targets) {
  const origin = new URL(d.website).origin;
  const home = await get(d.bookUrl && d.bookUrl.startsWith(origin) ? d.bookUrl : d.website);
  const inner = uniq([...home.matchAll(/href="([^"#]+)"/g)].map((m) => {
    try {
      return new URL(m[1], origin).href;
    } catch {
      return "";
    }
  }))
    .filter((u) => u.startsWith(origin) && /book|varaa|tour|safari|activit|experience|product|tuote|husky|reindeer|aurora|snowmobile/i.test(u) && !/\.(jpg|png|webp|pdf|css|js)(\?|$)/i.test(u))
    .slice(0, 5);
  const seen = { bokunChannels: [], bokunActivities: [], fareharbor: [], johku: [] };
  const add = (f) => {
    for (const k of Object.keys(seen)) seen[k] = uniq([...seen[k], ...f[k]]);
  };
  add(find(home));
  for (const u of inner) {
    if (seen.bokunChannels.length || seen.fareharbor.length || seen.johku.length) break;
    add(find(await get(u)));
  }
  const any = seen.bokunChannels.length || seen.fareharbor.length || seen.johku.length;
  console.log(`${doorId} | ${d.name} | engine1 says ${d.engine} | ${any ? JSON.stringify(seen) : "nothing found"}`);
  if (any) out.doors[doorId] = { name: d.name, website: d.website, sourceUrl: d.website, ...seen };
}
await writeFile("data/availability/rovaniemi.found-ids.json", JSON.stringify(out, null, 1));
console.log(`wrote ${Object.keys(out.doors).length} doors`);
