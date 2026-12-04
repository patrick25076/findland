// Opens /live with one business in focus, presses "Check a date", runs a check and saves a screenshot.
// node scripts/availability/see-box.mjs <base address> <door id> <screenshot path> [browser]
import { chromium } from "playwright";

const [base, doorId, shot, mode] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.route("**/live/state*", (route) => {
  const u = new URL(route.request().url());
  u.searchParams.set("focus", doorId);
  return route.continue({ url: u.href });
});
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(`${base}/live`, { waitUntil: "domcontentloaded", timeout: 60000 });
await p.locator('[data-testid="check-a-date"]').click({ timeout: 30000 });
await p.getByRole("button", { name: mode === "browser" ? "Check with a browser" : "Check", exact: true }).click();
await p.locator('[data-testid="availability-result"]').waitFor({ timeout: 30000 });
if (mode === "browser") await p.locator('[data-testid="availability-browser"] img, [data-testid="availability-result"] img').first().waitFor({ timeout: 90000 }).catch(() => console.log("no screenshot shown"));
await p.waitForTimeout(1500);
console.log((await p.locator('[data-testid="availability-result"]').innerText().catch(() => "")).replace(/\s+/g, " "));
console.log("browser panel:", (await p.locator('[data-testid="availability-browser"]').innerText().catch(() => "none")).replace(/\s+/g, " "));
await p.screenshot({ path: shot });
await b.close();
