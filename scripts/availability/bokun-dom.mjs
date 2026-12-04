// Looks at a Bokun calendar widget in a local browser: which buttons and day cells it has. Read only.
// Every request that is not a GET is blocked unless it is the month read, to see if the page still works.
// node scripts/availability/bokun-dom.mjs <widget address> <screenshot path> [day of month to click]
import { chromium } from "playwright";

const [url, shot, dayToClick] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
const blocked = [];
await p.route("**/*", (route) => {
  const r = route.request();
  const u = r.url();
  if (r.method() === "GET") return route.continue();
  if (/widgets\.bokun\.io\/widgets\/[0-9a-f-]+\/activity\/\d+\/(-1|\d{4})\/(-1|\d{1,2})\?/.test(u)) return route.continue();
  blocked.push(`${r.method()} ${u.slice(0, 110)}`);
  return route.abort();
});
p.on("response", async (r) => {
  if (/\/activity\/\d+\/(-1|\d{4})\//.test(r.url())) console.log("MONTH READ", r.request().postData());
});
await p.goto(url, { waitUntil: "networkidle", timeout: 40000 }).catch((e) => console.log("goto", e.message));
await p.waitForTimeout(2500);
const els = await p.locator("button, [role=button], a, input, select, td, [class*=day], [class*=Day]").evaluateAll((list) =>
  list.slice(0, 400).map((e) => ({
    tag: e.tagName,
    type: e.getAttribute("type") ?? "",
    cls: String(e.className).slice(0, 70),
    aria: e.getAttribute("aria-label") ?? "",
    text: (e.textContent ?? "").trim().slice(0, 40),
    testid: e.getAttribute("data-testid") ?? "",
    disabled: e.disabled ?? false,
  })),
);
const seen = new Set();
for (const e of els) {
  const k = `${e.tag}|${e.type}|${e.cls}|${e.aria ? "aria" : ""}|${e.testid}`;
  if (seen.has(k)) continue;
  seen.add(k);
  console.log(JSON.stringify(e));
}
if (dayToClick) {
  const cell = p.locator(`[data-testid*="day"], td, [class*="day"]`).filter({ hasText: new RegExp(`^\\s*${dayToClick}\\b`) }).first();
  console.log("click day", await cell.count());
  await cell.click({ timeout: 4000 }).catch((e) => console.log("click failed", e.message.split("\n")[0]));
  await p.waitForTimeout(2500);
  console.log("TEXT AFTER", (await p.innerText("body")).replace(/\s+/g, " ").slice(0, 1500));
}
console.log("BLOCKED", blocked);
await p.screenshot({ path: shot, fullPage: true });
await b.close();
