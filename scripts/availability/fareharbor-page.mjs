// Opens one FareHarbor time slot page in a local browser, the way a traveller would after our link, and prints
// the data addresses it reads and what the page shows (ticket types and prices). Read only: nothing is clicked,
// nothing is typed. Requests that are not GET are stopped, except the page's own feature settings read.
// node scripts/availability/fareharbor-page.mjs <slot page address> [screenshot path]
import { chromium } from "playwright";

const [url, shot] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1100, height: 1300 } });
let stopped = 0;
await p.route("**/*", (route) => {
  const r = route.request();
  if (r.method() === "GET" || /^https:\/\/featureassets\.org\/v1\/initialize/.test(r.url())) return route.continue();
  stopped++;
  if (/fareharbor\.com/.test(r.url())) console.log("STOPPED", r.method(), r.url().slice(0, 200));
  return route.abort();
});
p.on("response", async (r) => {
  if (!/fareharbor\.com\/api\//.test(r.url())) return;
  const body = await r.text().catch(() => "");
  console.log(`\n${r.request().method()} ${r.status()} ${r.url().slice(0, 220)} (${body.length} bytes)`);
  for (const m of body.matchAll(/.{60}"(total|price|amount|total_including_tax|display_total)[a-z_]*":.{120}/g)) {
    console.log("   ", m[0].slice(0, 220));
    if (!process.env.ALL) break;
  }
});
await p.goto(url, { waitUntil: "networkidle", timeout: 45000 }).catch((e) => console.log("goto", e.message));
await p.waitForTimeout(3000);
console.log("\nPAGE:", (await p.innerText("body")).replace(/\s+/g, " ").slice(0, 1200));
console.log("writes stopped:", stopped);
if (shot) await p.screenshot({ path: shot, fullPage: true });
await b.close();
