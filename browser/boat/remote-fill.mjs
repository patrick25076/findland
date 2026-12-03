// Runs INSIDE the boat machine: node remote-fill.mjs < job.json
// Opens the machine's own Chrome on its desktop (so the live view and the recording show it), fills one
// form on the allowed host and submits once. Prints one JSON line. No model is involved: each field is
// matched by its name, id, type and label, and every value comes from the job, which comes from the booking.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const job = JSON.parse(readFileSync(0, "utf8"));
const { url, allowedHost, values, outDir, typeDelayMs = 25 } = job;

const NAV_TIMEOUT_MS = 10_000;
const CAPTCHA =
  'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], ' +
  '.g-recaptcha, .h-captcha, .cf-turnstile, [name="g-recaptcha-response"], [name="cf-turnstile-response"]';
const NEVER_FILLED = ["password", "file", "hidden", "checkbox", "radio", "submit", "button", "email", "tel"];
// Checked in this order; a control is used for one key only.
const MATCHERS = [
  ["message", (c) => c.tag === "TEXTAREA" || /message|details|comment|notes/.test(c.hint)],
  ["date", (c) => c.type === "date" || /date|day/.test(c.hint)],
  ["time", (c) => c.type === "time" || /time|hour/.test(c.hint)],
  ["party_size", (c) => /people|party|guests|persons|size/.test(c.hint)],
  ["service", (c) => /service|what|subject|job/.test(c.hint)],
  ["name", (c) => /name/.test(c.hint)],
];

const hostOf = (u) => {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
};
const out = { status: "error", submitted: false, files: {}, planner: "rules" };
const finish = (extra) => {
  console.log(JSON.stringify({ ...out, ...extra }));
};

if (hostOf(url) !== allowedHost) {
  finish({ status: "needs_human", reason: "host not on the allowlist" });
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  env: { ...process.env, DISPLAY: ":0" },
  args: ["--no-first-run", "--no-default-browser-check", "--window-position=0,0", "--window-size=1920,1080", "--start-maximized"],
});
try {
  const ctx = await browser.newContext({ viewport: null });
  ctx.setDefaultTimeout(4_000);
  // Nothing loads from, and nothing is sent to, any host but the allowed one.
  await ctx.route("**/*", (route) => {
    const u = route.request().url();
    return !u.startsWith("http") || hostOf(u) === allowedHost ? route.continue() : route.abort();
  });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });

  const blocker = await (async () => {
    if (hostOf(page.url()) !== allowedHost) return "redirected off the allowed host";
    if ((await page.locator(CAPTCHA).count()) > 0) return "captcha";
    if ((await page.locator("form").count()) === 0) return "no_form";
    if ((await page.locator('form input[type="password"]').count()) > 0) return "login";
    return null;
  })();
  if (blocker) {
    finish({ status: "needs_human", reason: blocker });
  } else {
    const form = page.locator("form").first();
    const controls = await form.locator("input, textarea, select").evaluateAll((els) =>
      els.map((e, index) => ({
        index,
        tag: e.tagName,
        type: (e.getAttribute("type") ?? "text").toLowerCase(),
        hint: `${e.getAttribute("name") ?? ""} ${e.id} ${e.getAttribute("placeholder") ?? ""} ${e.closest("label")?.textContent ?? ""}`.toLowerCase(),
      })),
    );
    const used = new Set();
    const plan = [];
    for (const [key, matches] of MATCHERS) {
      const c = controls.find((x) => !used.has(x.index) && !NEVER_FILLED.includes(x.type) && matches(x));
      if (!c || typeof values[key] !== "string") continue;
      used.add(c.index);
      plan.push({ key, ...c });
    }
    const action = await form.evaluate((f) => f.action);
    if (!plan.some((p) => p.key === "message")) {
      finish({ status: "needs_human", reason: "no message field to say an AI assistant sent this" });
    } else if (hostOf(action) !== allowedHost) {
      finish({ status: "needs_human", reason: "the form posts to another host" });
    } else {
      plan.sort((a, b) => a.index - b.index);
      for (const p of plan) {
        const el = form.locator("input, textarea, select").nth(p.index);
        const value = values[p.key]; // from the booking, never from a model
        if (p.tag === "SELECT") await el.selectOption(value);
        else if (p.tag === "TEXTAREA" || ["text", "search"].includes(p.type)) {
          await el.pressSequentially(value, { delay: typeDelayMs, timeout: 20_000 });
        } else await el.fill(value);
      }
      out.files.before = `${outDir}/before.png`;
      await page.screenshot({ path: out.files.before });
      out.submitted = true;
      await form.locator('button[type="submit"], input[type="submit"], button:not([type])').first().click();
      await page.waitForLoadState("load", { timeout: NAV_TIMEOUT_MS });
      out.files.after = `${outDir}/after.png`;
      await page.screenshot({ path: out.files.after });
      const receivedText = (await page.innerText("body")).slice(0, 3000);
      await page.waitForTimeout(1200);
      finish({ status: "done", finalUrl: page.url(), receivedText, filled: plan.map((p) => p.key) });
    }
  }
} catch (err) {
  finish({ reason: String(err?.message ?? err).split("\n")[0] });
} finally {
  await browser.close().catch(() => {});
}
