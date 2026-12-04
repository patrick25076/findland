// What does the Bokun calendar send when "+" is pressed once? Local browser, writes blocked. Read only.
import { chromium } from "playwright";

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
await p.route("**/*", (route) => {
  const r = route.request();
  if (r.method() === "GET" || /widgets\.bokun\.io\/widgets\/[0-9a-f-]+\/activity\/\d+\/(-1|\d{4})\/(-1|\d{1,2})\?/.test(r.url())) return route.continue();
  return route.abort();
});
p.on("request", (r) => {
  if (r.method() !== "GET" && r.url().includes("widgets.bokun.io")) console.log(Date.now() % 100000, r.method(), r.url().replace(/\?.*/, "").slice(-60), r.postData());
});
await p.goto(process.argv[2], { waitUntil: "networkidle", timeout: 40000 });
console.log(Date.now() % 100000, "loaded");
await p.locator('[data-testid="plus-button"]').first().click();
console.log(Date.now() % 100000, "clicked plus");
await p.waitForTimeout(4000);
console.log((await p.innerText("body")).replace(/\s+/g, " ").slice(0, 200));
await b.close();
