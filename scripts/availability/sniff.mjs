// Opens one booking widget in a local browser and prints the addresses it loads data from. Read only: no clicks.
// node scripts/availability/sniff.mjs <widget address> [screenshot path]
import { chromium } from "playwright";

const url = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage();
const seen = [];
p.on("response", async (r) => {
  const t = r.request().resourceType();
  if (t !== "xhr" && t !== "fetch") return;
  let body = "";
  try {
    body = (await r.text()).slice(0, 700);
  } catch {}
  seen.push({ m: r.request().method(), u: r.url(), s: r.status(), post: (r.request().postData() || "").slice(0, 500), body });
});
await p.goto(url, { waitUntil: "networkidle", timeout: 40000 }).catch((e) => console.log("goto", e.message));
await p.waitForTimeout(3000);
for (const s of seen) console.log(JSON.stringify(s));
if (process.argv[3]) await p.screenshot({ path: process.argv[3] }).catch(() => {});
await b.close();
