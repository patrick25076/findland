// Screenshot of a page for the task proof: node scripts/tours/shot.mjs <url> <file.png>
import { chromium } from "playwright";

const [url, out] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(9000);
console.log(await page.locator("header").first().innerText());
await page.screenshot({ path: out });
await browser.close();
