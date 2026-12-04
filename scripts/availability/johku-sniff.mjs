// Opens one Johku product page in a local browser and prints the data addresses its own booking calendar reads.
// Read only: every request that is not a GET is stopped. It may click "next month" and one open day, as a
// visitor choosing a date would. It never clicks anything else.
// node scripts/availability/johku-sniff.mjs <product page> [dom|click] [screenshot path]
import { chromium } from "playwright";

const [url, mode = "dom", shot] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 1400 } });
let stopped = 0;
await p.route("**/*", (route) => {
  if (route.request().method() === "GET") return route.continue();
  stopped++;
  console.log("STOPPED", route.request().method(), route.request().url().slice(0, 160));
  return route.abort();
});
p.on("response", async (r) => {
  if (!/\/api\//.test(r.url()) || /time\.json|get-session/.test(r.url())) return;
  const body = await r.text().catch(() => "");
  console.log(`\n${r.request().method()} ${r.status()} ${r.url()}\n   ${body.slice(0, Number(process.env.BODY ?? 500))}`);
});
await p.goto(url, { waitUntil: "networkidle", timeout: 40000 }).catch((e) => console.log("goto", e.message));
await p.waitForTimeout(1500);

const cal = p.locator('[class*="calendar" i], [class*="datepicker" i], [role="grid"]').first();
if (mode === "dom") {
  console.log("\ncalendar elements:", await p.locator('[class*="calendar" i], [class*="datepicker" i], [role="grid"]').count());
  if (await cal.count()) console.log((await cal.evaluate((e) => e.outerHTML)).replace(/\s+/g, " ").slice(0, 5000));
  const buttons = await p.locator("button").evaluateAll((els) => els.map((e) => `${(e.innerText || "").trim().slice(0, 30)}|${e.getAttribute("aria-label") ?? ""}|${e.className.slice(0, 60)}|${e.disabled}`));
  console.log("\nbuttons:\n" + buttons.join("\n").slice(0, 4000));
}
if (mode === "click") {
  const daySel = process.env.DAY_SELECTOR;
  const nextSel = process.env.NEXT_SELECTOR;
  for (let i = 0; i < Number(process.env.MONTHS ?? 0); i++) {
    await p.locator(nextSel).first().click();
    await p.waitForTimeout(1500);
  }
  const day = p.locator(daySel).first();
  console.log("\nopen days found:", await p.locator(daySel).count(), "clicking:", (await day.innerText().catch(() => "")).trim());
  await day.click();
  await p.waitForTimeout(3000);
  console.log("\nAFTER CLICK text:", (await p.innerText("body")).replace(/\s+/g, " ").slice(Number(process.env.FROM ?? 0), Number(process.env.FROM ?? 0) + 1500));
}
console.log("\nwrites stopped:", stopped);
if (shot) await p.screenshot({ path: shot, fullPage: true });
await b.close();
