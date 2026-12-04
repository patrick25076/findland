// Opens a booking link in a local browser, the way a traveller would, and saves a screenshot. Read only:
// every request that is not a GET is stopped, nothing is clicked.
// node scripts/availability/see-link.mjs <address> <screenshot path>
import { chromium } from "playwright";

const [url, shot] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1100, height: 1000 } });
let stopped = 0;
await p.route("**/*", (route) => {
  if (route.request().method() === "GET") return route.continue();
  stopped++;
  console.log("STOPPED", route.request().method(), route.request().url().slice(0, 150), (route.request().postData() ?? "").slice(0, 200));
  return route.abort();
});
await p.goto(url, { waitUntil: "networkidle", timeout: 40000 }).catch((e) => console.log("goto", e.message));
await p.waitForTimeout(2500);
console.log("final address:", p.url());
console.log((await p.innerText("body")).replace(/\s+/g, " ").slice(0, 700));
console.log("writes stopped:", stopped);
await p.screenshot({ path: shot });
await b.close();
