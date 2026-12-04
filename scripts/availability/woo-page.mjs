// Opens one WooCommerce product page in a local browser and prints what its booking calendar loads and which
// requests it would need that are not plain reads. Read only: nothing is clicked or typed, every request that is
// not a GET is stopped and listed.
// node scripts/availability/woo-page.mjs <product page> [screenshot path]
import { chromium } from "playwright";

const [url, shot] = process.argv.slice(2);
const host = new URL(url).hostname;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 1500 } });
await p.route("**/*", (route) => {
  const r = route.request();
  if (r.method() === "GET") return route.continue();
  if (r.url().includes(host)) console.log("STOPPED", r.method(), r.url().slice(0, 160), "|", (r.postData() ?? "").slice(0, 300));
  return route.abort();
});
p.on("response", async (r) => {
  const t = r.request().resourceType();
  if ((t !== "xhr" && t !== "fetch") || !r.url().includes(host)) return;
  console.log(`GET ${r.status()} ${r.url().slice(0, 220)}\n   ${(await r.text().catch(() => "")).slice(0, 400)}`);
  if (/find_booked_day_blocks/.test(r.url())) { const j = await r.json().catch(() => null); if (j) for (const [k, v] of Object.entries(j)) console.log("   KEY", k, "=>", JSON.stringify(v).slice(0, 330)); }
});
await p.goto(url, { waitUntil: "networkidle", timeout: 45000 }).catch((e) => console.log("goto", e.message));
await p.waitForTimeout(2500);
const html = await p.content();
for (const m of html.matchAll(/var (wc_bookings_[a-z_]+|booking_form_params|wc_bookings_booking_form[a-z_]*) = (\{.{0,700})/g)) console.log(`\nPAGE DATA ${m[1]}: ${m[2].slice(0, 700)}`);
console.log("\nfully booked / not bookable day cells:", await p.locator(".fully_booked, .not_bookable").count(), "| bookable day cells:", await p.locator("td.bookable").count());
console.log("PAGE:", (await p.innerText("body")).replace(/\s+/g, " ").slice(0, 600));
if (shot) await p.screenshot({ path: shot, fullPage: false });
await b.close();
