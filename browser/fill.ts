import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Browser, Page } from "playwright";
import type { FormValues } from "@/owner-channel/form/booking-fields";
import { planForm } from "./plan";

const NAV_TIMEOUT_MS = 8_000;
const STEP_TIMEOUT_MS = 3_000;
const FRAME_EVERY_MS = 400;
const TYPE_DELAY_MS = Number(process.env.FORM_TYPE_DELAY_MS ?? 12);
const MAX_FORM_HTML = 30_000;
const TYPED = ["text", "search", "tel", "email", "url"];
const SET = ["date", "time", "number", "datetime-local"];
const CAPTCHA =
  'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], ' +
  '.g-recaptcha, .h-captcha, .cf-turnstile, [name="g-recaptcha-response"], [name="cf-turnstile-response"]';

export type FillOutcome = {
  status: "done" | "needs_human" | "error";
  submitted: boolean;
  reason?: string;
  finalUrl?: string;
  receivedText?: string;
  planner?: string;
  files: { before?: string; after?: string; video?: string };
};

type FillInput = {
  browser: Browser;
  url: string;
  allowedHost: string;
  values: FormValues;
  outDir: string;
  onFrame: (jpeg: Buffer) => void;
  // Called just before the one click on submit, so "submitted" is on disk before anything is sent.
  beforeSubmit: () => Promise<void>;
};

// The allowed host is a host with its port ("findland.app", "localhost:3111"). Plain http only on localhost.
function onHost(url: string, allowedHost: string): boolean {
  try {
    const u = new URL(url);
    return u.host === allowedHost && (u.protocol === "https:" || (u.protocol === "http:" && u.hostname === "localhost"));
  } catch {
    return false;
  }
}

// The form's HTML for the model, and its shape (action plus the controls' tag, type, name and id). The
// shape is the key the selectors are remembered under, so markup noise does not cost a second model call.
async function readForm(page: Page): Promise<{ html: string; shape: string }> {
  return page.locator("form").evaluateAll((els, max) => {
    const shape = els.map((f) => {
      const controls = [...f.querySelectorAll("input, select, textarea, button")];
      return `${f.getAttribute("action")}|${controls.map((c) => `${c.tagName}:${c.getAttribute("type")}:${c.getAttribute("name")}:${c.id}`).join(",")}`;
    });
    return { html: els.map((e) => e.outerHTML).join("\n").slice(0, max), shape: shape.join("\n") };
  }, MAX_FORM_HTML);
}

// Reads the form once at start so the first fill in front of people does not wait for the model.
export async function warmPlan(browser: Browser, url: string, allowedHost: string): Promise<string> {
  if (!onHost(url, allowedHost)) return "host not on the allowlist";
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    if (!onHost(page.url(), allowedHost)) return "redirected off the allowed host";
    const form = await readForm(page);
    if (!form.html) return "no_form";
    const { plan, by } = await planForm(form.html, form.shape);
    return `${by} blocker=${plan.blocker} fields=${plan.fields.length}`;
  } catch (err) {
    return `failed: ${(err as Error).message.split("\n")[0]}`;
  } finally {
    await ctx.close().catch(() => {});
  }
}

// Opens one form page on the allowed host, fills it from the booking's values and submits once.
// Stops with needs_human before typing anything when the page has a captcha, a login or no form.
export async function fillForm({ browser, url, allowedHost, values, outDir, onFrame, beforeSubmit }: FillInput): Promise<FillOutcome> {
  const out: FillOutcome = { status: "error", submitted: false, files: {} };
  const stop = (reason: string): FillOutcome => ({ ...out, status: "needs_human", reason });
  const fail = (reason: string): FillOutcome => ({ ...out, status: "error", reason });
  if (!onHost(url, allowedHost)) return stop("host not on the allowlist");

  await mkdir(outDir, { recursive: true });
  const size = { width: 1280, height: 720 };
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: outDir, size }, serviceWorkers: "block" });
  ctx.setDefaultTimeout(STEP_TIMEOUT_MS);
  // Nothing loads from, and nothing is sent to, any host but the allowed one.
  await ctx.route("**/*", (route) => {
    const u = route.request().url();
    return !u.startsWith("http") || onHost(u, allowedHost) ? route.continue() : route.abort();
  });
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page: Page = await ctx.newPage();

  let shooting = false;
  const frame = async () => {
    if (shooting) return;
    shooting = true;
    try {
      onFrame(await page.screenshot({ type: "jpeg", quality: 60 }));
    } catch {
      // the page is navigating or closed
    } finally {
      shooting = false;
    }
  };
  const live = setInterval(frame, FRAME_EVERY_MS);

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    if (!onHost(page.url(), allowedHost)) return stop("redirected off the allowed host");
    if ((await page.locator(CAPTCHA).count()) > 0) return stop("captcha");
    if ((await page.locator('form input[type="password"]').count()) > 0) return stop("login");

    const form = await readForm(page);
    if (!form.html) return stop("no_form");

    const { plan, by } = await planForm(form.html, form.shape).catch((err: Error) => ({ plan: null, by: `planner failed: ${err.message}` }));
    out.planner = by;
    if (!plan) return stop(by);
    if (plan.blocker !== "none") return stop(plan.blocker);
    if (!plan.fields.some((f) => f.key === "message")) return stop("no message field to say an AI assistant sent this");

    // The submit control must be a real submit button of a form that posts to the allowed host, and
    // every field we type into must belong to that same form.
    const submit = page.locator(plan.submit_selector).first();
    const target = await submit.evaluate((e) => {
      const button = e as HTMLButtonElement;
      if (!e.matches("button:not([type=button]):not([type=reset]), input[type=submit]") || !button.form) return null;
      button.form.setAttribute("data-findland-form", "1");
      return button.formAction || button.form.action;
    });
    if (!target) return stop("the plan's submit button is not the submit button of a form");
    if (!onHost(target, allowedHost)) return stop("the form posts to another host");

    const seen = new Set<string>();
    for (const f of plan.fields) {
      if (seen.has(f.key)) continue;
      seen.add(f.key);
      const el = page.locator(f.selector).first();
      const kind = await el.evaluate((e) => ({
        tag: e.tagName,
        type: (e.getAttribute("type") ?? "text").toLowerCase(),
        ours: Boolean(e.closest("form[data-findland-form]")),
      }));
      const fillable = kind.tag === "SELECT" || kind.tag === "TEXTAREA" || (kind.tag === "INPUT" && [...TYPED, ...SET].includes(kind.type));
      if (!kind.ours || !fillable) return stop(`the plan pointed at a field we do not fill (${f.selector})`);
      const value = values[f.key]; // from the booking, never from the model
      if (kind.tag === "SELECT") await el.selectOption(value);
      else if (kind.tag === "TEXTAREA" || TYPED.includes(kind.type)) await el.pressSequentially(value, { delay: TYPE_DELAY_MS, timeout: 10_000 });
      else await el.fill(value);
    }

    out.files.before = path.join(outDir, "before.png");
    await page.screenshot({ path: out.files.before });
    await beforeSubmit();
    out.submitted = true;
    // The answer to the submit: the page's own navigation, after any redirect.
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.request().isNavigationRequest() && r.request().frame() === page.mainFrame() && (r.status() < 300 || r.status() >= 400),
        { timeout: NAV_TIMEOUT_MS },
      ),
      submit.click(),
    ]);
    await page.waitForLoadState("load", { timeout: NAV_TIMEOUT_MS });
    out.finalUrl = page.url();
    if (!onHost(out.finalUrl, allowedHost)) return fail("the form's answer came from another host");
    await frame();
    out.files.after = path.join(outDir, "after.png");
    await page.screenshot({ path: out.files.after });
    if (!response.ok()) return fail(`the form answered HTTP ${response.status()}`);
    out.receivedText = (await page.innerText("body")).slice(0, 3000);
    await page.waitForTimeout(600);
    return { ...out, status: "done" };
  } catch (err) {
    return fail((err as Error).message.split("\n")[0]);
  } finally {
    clearInterval(live);
    await ctx.close().catch(() => {});
    const video = page.video();
    if (video) {
      out.files.video = path.join(outDir, "video.webm");
      await video.saveAs(out.files.video).catch(() => delete out.files.video);
      await video.delete().catch(() => {});
    }
  }
}
