// READ ONLY look at public pages in a normal, visible Chrome on a boat machine. It opens each address once,
// reads what a visitor sees and takes a picture. It clicks nothing but the cookie banner and the date picker,
// types nothing, adds nothing to a cart, and never retries a refusal: a block or a bot check is the answer.
//   node --env-file-if-exists=.env.local --import tsx src/act/probe-read.ts <out dir> <url> [<url> ...]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { actMachines } from "@/act/drive";

const [out, ...urls] = process.argv.slice(2);
if (!out || !urls.length) throw new Error("usage: probe-read.ts <out dir> <url> ...");

const SCRIPT = String.raw`
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const urls = JSON.parse(readFileSync(0, "utf8"));
const ctx = await chromium.launchPersistentContext("/home/user/probe-profile", {
  channel: "chrome", headless: false, viewport: null, env: { ...process.env, DISPLAY: ":0" },
  args: ["--no-first-run", "--no-default-browser-check", "--window-position=0,0", "--window-size=1920,1080", "--start-maximized"],
});
const page = ctx.pages()[0] || (await ctx.newPage());
const BOT = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], iframe[src*="datadome"], .g-recaptcha, .h-captcha, .cf-turnstile, #px-captcha';
const results = [];
let n = 0;
for (const spec of urls) {
  n++;
  const [url, clicks] = spec.split("@@");
  const r = { n, url, status: null, finalUrl: null, title: null, bot: false, text: "", found: {} };
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    r.status = res ? res.status() : null;
    await page.waitForTimeout(3500);
    // Only what a visitor does before asking for times: turn cookies down and open the date and people controls.
    for (const label of (clicks || "").split("|").filter(Boolean)) {
      const el = page.getByText(label, { exact: true }).first();
      if (await el.isVisible().catch(() => false)) { await el.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(2500); r.clicked = (r.clicked || []).concat(label); }
      else r.missed = (r.missed || []).concat(label);
    }
    r.finalUrl = page.url();
    r.title = await page.title();
    r.bot = (await page.locator(BOT).count()) > 0;
    const body = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
    r.text = body.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").slice(0, 6000);
    for (const [k, re] of Object.entries({ freeCancel: /free cancellation[^\n]{0,120}/i, payLater: /reserve now[^\n]{0,80}pay later[^\n]{0,120}/i, cancelUpTo: /cancel up to[^\n]{0,120}/i, card: /(credit|debit) card[^\n]{0,100}/i, login: /(log in|sign in|continue with)[^\n]{0,60}/i })) {
      const m = body.match(re);
      if (m) r.found[k] = m[0];
    }
  } catch (e) { r.error = String(e && e.message || e).split("\n")[0].slice(0, 200); }
  await page.screenshot({ path: "/home/user/probe-" + n + ".jpg", type: "jpeg", quality: 60 }).catch(() => {});
  results.push(r);
}
writeFileSync("/home/user/probe.json", JSON.stringify(results));
await ctx.close();
process.exit(0);
`;

async function main() {
  const machines = actMachines();
  const id = await machines.start({ label: "act-probe", idempotencyKey: `findland-probe-${Date.now()}`, ttlSeconds: 600 });
  try {
    await machines.writeFile(id, "/home/user/probe/probe.mjs", SCRIPT);
    const install = await machines.run(id, "cd /home/user/probe && npm i playwright-core@1.65.2 --no-audit --no-fund --silent", { timeoutSeconds: 60 });
    if (install.exitCode !== 0) throw new Error("driver did not install");
    const run = await machines.run(id, "cd /home/user/probe && node probe.mjs", { stdin: JSON.stringify(urls), timeoutSeconds: 150 });
    if (run.exitCode !== 0) console.log("exit", run.exitCode, run.stderr.slice(0, 400));
    await mkdir(out, { recursive: true });
    const json = await machines.download(id, "/home/user/probe.json");
    await writeFile(path.join(out, "probe.json"), json);
    for (let i = 1; i <= urls.length; i++) {
      const jpg = await machines.download(id, `/home/user/probe-${i}.jpg`).catch(() => null);
      if (jpg) await writeFile(path.join(out, `probe-${i}.jpg`), jpg);
    }
    for (const r of JSON.parse(json.toString()) as { n: number; url: string; status: number | null; title: string | null; bot: boolean; finalUrl: string | null; found: object; error?: string }[]) {
      console.log(`${r.n} status ${r.status} bot=${r.bot} title=${JSON.stringify(r.title)} final=${r.finalUrl} found=${JSON.stringify(r.found)} ${r.error ?? ""}`);
    }
  } finally {
    await machines.remove(id).catch(() => {});
  }
}
void main().then(() => process.exit(0));
