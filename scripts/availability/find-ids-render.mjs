// For websites that build their booking widget's address in the browser: opens the page in a local browser and
// prints the booking system addresses it asks for, which carry the widget's id. Read only: nothing is clicked or
// typed, and every request that is not a GET is stopped.
// node scripts/availability/find-ids-render.mjs <page> [<page> ...]
import { chromium } from "playwright";

const b = await chromium.launch();
for (const url of process.argv.slice(2)) {
  const p = await b.newPage();
  const seen = new Set();
  await p.route("**/*", (route) => (route.request().method() === "GET" ? route.continue() : route.abort()));
  p.on("request", (r) => {
    const u = r.url();
    const bokun = u.match(/bokun\.io\/.*?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/(?:experience|experience-calendar|product-list)\/(\d+))?/i);
    if (bokun) seen.add(`bokun channel ${bokun[1].toLowerCase()}${bokun[2] ? ` tour or list ${bokun[2]}` : ""}`);
    const fh = u.match(/fareharbor\.com\/(?:embeds\/(?:book|script\/[a-z-]+|calendar)|api\/v1\/companies|api\/embed)\/([a-z0-9-]+)\//i);
    if (fh) seen.add(`fareharbor ${fh[1]}`);
  });
  await p.goto(url, { waitUntil: "networkidle", timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const html = await p.content();
  for (const m of html.matchAll(/fareharbor\.com\/embeds\/book\/([a-z0-9-]+)\//gi)) seen.add(`fareharbor ${m[1]}`);
  for (const m of html.matchAll(/online-sales\/([0-9a-f-]{36})\/(?:experience|experience-calendar|product-list)\/(\d+)/gi)) seen.add(`bokun channel ${m[1].toLowerCase()} tour or list ${m[2]}`);
  console.log(url, "=>", [...seen].join(" | ") || "nothing");
  await p.close();
  await new Promise((r) => setTimeout(r, 2000));
}
await b.close();
