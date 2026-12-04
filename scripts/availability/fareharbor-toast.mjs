// Finds which stopped request makes FareHarbor's page show "Could not reach FareHarbor", and the markup of that
// notice. Read only: nothing is clicked or typed, every request that is not a GET is stopped.
// node scripts/availability/fareharbor-toast.mjs <slot page address> [address pattern to let through]
import { chromium } from "playwright";

const [url, allow] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
await p.route("**/*", (route) => {
  const r = route.request();
  if (r.method() === "GET" || (allow && new RegExp(allow).test(r.url()))) return route.continue();
  if (/fareharbor/.test(r.url())) console.log("stopped", r.method(), r.url().slice(0, 140), (r.postData() ?? "").slice(0, 160));
  return route.abort();
});
await p.goto(url, { waitUntil: "networkidle", timeout: 45000 }).catch(() => {});
await p.waitForTimeout(2500);
const notice = p.locator(':text("Could not reach FareHarbor")').first();
console.log("notice shown:", (await notice.count()) > 0);
if (await notice.count()) console.log((await notice.evaluate((e) => (e.closest('[class*="toast" i], [class*="notif" i], [role="alert"]') ?? e.parentElement.parentElement).outerHTML)).replace(/\s+/g, " ").slice(0, 900));
await b.close();
