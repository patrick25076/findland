import { z } from "zod";
import { getBoat, type BoatMachines } from "./machines";
import { READ_RULES, blockedAction, blockedRequest, type ReadRules } from "./read-guard";

// Read only visits to a real business's own booking page, on a boat cloud machine.
// This driver has no way to type or submit: its only verb is "click", and every click and every request
// passes read-guard.ts first. The forms we fill are still only our own pages: that is driver.ts, with its own list.

// The booking pages a read only visit may open. Separate from the list of forms we fill (driver.ts).
export const READ_ONLY_HOSTS = ["widgets.bokun.io", "fareharbor.com"];

const REMOTE_DIR = "/home/user/read";

export type ReadStep =
  // Click the first (or last) match, up to `times` times. Missing or disabled: skipped, the visit goes on.
  | { do: "click"; selector: string; times?: number; pick?: "first" | "last"; why: string }
  // Click until the page's own calendar read asks for this many people.
  | { do: "click"; selector: string; untilQuantity: number; why: string };

export type ReadJob = {
  url: string;
  steps: ReadStep[];
  // Answers of the page's own data reads to bring back, by address pattern.
  capture: { name: string; pattern: string }[];
  // The only non-GET requests that may leave: the page's own calendar reads.
  readPosts: string[];
  // Words the page shows once it has drawn what we came to read. The browser waits for them, up to 8 seconds.
  waitForText?: string;
};

const RemoteResult = z.object({
  status: z.enum(["done", "stopped", "error"]),
  reason: z.string().optional(),
  finalUrl: z.string().optional(),
  text: z.string().optional(),
  captured: z.record(z.string(), z.unknown()).default({}),
  clicks: z.array(z.string()).default([]),
  refused: z.array(z.string()).default([]),
  blockedRequests: z.number().default(0),
  screenshot: z.boolean().default(false),
});
export type ReadVisit = Omit<z.infer<typeof RemoteResult>, "screenshot"> & { ms: number; machineId?: string; screenshot: Buffer | null };

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

export const mayRead = (url: string) => url.startsWith("https://") && READ_ONLY_HOSTS.includes(hostOf(url));

/** The script that runs inside the machine. The guard's source is sent with it, so the same rule runs there. */
export function remoteScript(): string {
  return `// Runs INSIDE the boat machine: node remote-read.mjs < job.json. Read only: clicks, never types, never submits.
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
const __name = (f) => f;
const blockedAction = ${blockedAction.toString()};
const blockedRequest = ${blockedRequest.toString()};
${REMOTE_MAIN}`;
}

const REMOTE_MAIN = String.raw`
const { url, steps, capture, rules, hosts, shotPath, waitForText } = JSON.parse(readFileSync(0, "utf8"));
const out = { status: "error", captured: {}, clicks: [], refused: [], blockedRequests: 0, screenshot: false };
const finish = (extra) => console.log(JSON.stringify({ ...out, ...extra }));
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ""; } };
const CAPTCHA = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], .g-recaptcha, .h-captcha, .cf-turnstile';
let quantity = 0;
let page = null;

const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  env: { ...process.env, DISPLAY: ":0" },
  args: ["--no-first-run", "--no-default-browser-check", "--window-position=0,0", "--window-size=1920,1080", "--start-maximized"],
});
try {
  const ctx = await browser.newContext({ viewport: null, serviceWorkers: "block" });
  ctx.setDefaultTimeout(4000);
  await ctx.route("**/*", (route) => {
    const r = route.request();
    const why = r.url().startsWith("http") ? blockedRequest(r.method(), r.url(), rules) : null;
    if (why) { out.blockedRequests++; return route.abort(); }
    // No frame, tab or popup may load a page from a site that is not on the read list.
    if (r.isNavigationRequest() && r.url().startsWith("http") && !hosts.includes(hostOf(r.url()))) { out.blockedRequests++; return route.abort(); }
    return route.continue();
  });
  page = await ctx.newPage();
  // One tab only: anything the page opens is closed at once.
  ctx.on("page", (p) => { if (p !== page) { out.blockedRequests++; p.close().catch(() => {}); } });
  page.on("response", async (res) => {
    for (const c of capture) {
      if (!new RegExp(c.pattern).test(res.url())) continue;
      const sent = res.request().postData();
      try {
        const q = sent ? JSON.parse(sent).pricingCategories?.reduce((n, x) => n + (x.quantity || 0), 0) : undefined;
        const body = await res.json();
        if (q !== undefined) quantity = q;
        out.captured[c.name] = body;
        out.captured[c.name + "Quantity"] = q;
      } catch {}
    }
  });
  await page.goto(url, { waitUntil: "networkidle", timeout: 20000 }).catch(() => {});
  if (waitForText) await page.getByText(waitForText).first().waitFor({ state: "visible", timeout: 8000 }).catch(() => {});

  let stop = null;
  if (!hosts.includes(hostOf(page.url()))) stop = "their page sent the browser somewhere else";
  else if ((await page.locator(CAPTCHA).count()) > 0) stop = "their page asks to prove you are human";
  else if ((await page.locator('input[type="password"]').count()) > 0) stop = "needs a login";
  else if ((await page.innerText("body").catch(() => "")).trim().length < 20) stop = "their page did not load";

  const click = async (selector, pick) => {
    const all = page.locator(selector);
    const n = await all.count();
    if (n === 0) return "missing";
    const el = pick === "last" ? all.last() : all.first();
    const target = await el.evaluate((e) => ({
      tag: e.tagName, type: e.getAttribute("type") ?? "", submits: e.tagName === "BUTTON" && e.type === "submit" && Boolean(e.closest("form")), text: (e.innerText ?? e.textContent ?? "").slice(0, 120),
      label: e.getAttribute("aria-label") ?? "", name: e.getAttribute("name") ?? "", id: e.id ?? "",
      placeholder: e.getAttribute("placeholder") ?? "", href: e.getAttribute("href") ?? "",
      editable: e.isContentEditable, inForm: Boolean(e.closest("form")), disabled: Boolean(e.disabled),
    }));
    const why = blockedAction({ do: "click", target }, rules);
    if (why) { out.refused.push(selector + ": " + why); return "refused"; }
    if (target.disabled) return "disabled";
    // The page re-reads its calendar about half a second after a click. Wait for that answer, not for silence.
    const answer = page.waitForResponse((r) => capture.some((c) => new RegExp(c.pattern).test(r.url())), { timeout: 2500 }).catch(() => null);
    await el.click({ timeout: 4000 });
    await answer;
    await page.waitForTimeout(500);
    return "clicked";
  };

  for (const step of stop ? [] : steps) {
    const why = blockedAction({ do: step.do, target: { tag: "" } }, rules);
    if (why) { out.refused.push(step.do + ": " + why); continue; }
    if (step.untilQuantity) {
      for (let i = 0; i < 30 && quantity < step.untilQuantity; i++) {
        const r = await click(step.selector, "first");
        if (r !== "clicked") break;
        out.clicks.push(step.why);
      }
      continue;
    }
    for (let i = 0; i < (step.times ?? 1); i++) {
      const r = await click(step.selector, step.pick);
      if (r !== "clicked") { if (r !== "refused") out.clicks.push(step.why + ": " + r); break; }
      out.clicks.push(step.why);
    }
    if (!hosts.includes(hostOf(page.url()))) { stop = "their page sent the browser somewhere else"; break; }
  }

  await page.waitForTimeout(600);
  await page.screenshot({ path: shotPath, type: "jpeg", quality: 60 }).then(() => { out.screenshot = true; }).catch(() => {});
  const text = (await page.innerText("body").catch(() => "")).replace(/\s+/g, " ").slice(0, 2500);
  await page.waitForTimeout(1500);
  finish({ status: stop ? "stopped" : "done", reason: stop ?? undefined, finalUrl: page.url(), text });
} catch (err) {
  finish({ reason: String(err?.message ?? err).split("\n")[0] });
} finally {
  await browser.close().catch(() => {});
}
`;

type ReadInput = {
  id: string;
  job: ReadJob;
  rules?: ReadRules;
  machines?: BoatMachines;
  onLive?: (liveUrl: string) => void;
};

/** Opens one allowed booking page on a fresh boat machine, clicks the given read only steps, brings back what the page loaded and a screenshot, deletes the machine. */
export async function readPageOnBoat(input: ReadInput): Promise<ReadVisit> {
  const { id, job, machines = getBoat(), onLive } = input;
  const rules: ReadRules = { ...(input.rules ?? READ_RULES), readPosts: job.readPosts };
  const t0 = Date.now();
  const base: ReadVisit = { status: "error", captured: {}, clicks: [], refused: [], blockedRequests: 0, screenshot: null, ms: 0 };
  const end = (extra: Partial<ReadVisit>): ReadVisit => ({ ...base, ...extra, ms: Date.now() - t0 });
  if (!mayRead(job.url)) return end({ status: "stopped", reason: "this page is not on the list of booking pages we read" });
  // Checked here too, before a machine is started: a job with any verb but click never leaves this process.
  for (const step of job.steps) {
    const why = blockedAction({ do: step.do, target: { tag: "" } }, rules);
    if (why) return end({ status: "stopped", reason: why });
  }

  let machineId: string | undefined;
  try {
    machineId = await machines.start({ label: id, idempotencyKey: `findland-read-${id}-${Math.floor(t0 / 60_000)}`, ttlSeconds: 300 });
    const [liveUrl] = await Promise.all([
      machines.liveUrl(machineId).catch(() => ""),
      machines
        .writeFile(machineId, `${REMOTE_DIR}/remote-read.mjs`, remoteScript())
        .then(() => machines.run(machineId!, `cd ${REMOTE_DIR} && npm i playwright-core@1.65.2 --no-audit --no-fund --silent`, { timeoutSeconds: 40 })),
    ]);
    if (liveUrl) onLive?.(liveUrl);
    const shotPath = `${REMOTE_DIR}/shot.jpg`;
    const run = await machines.run(machineId, `cd ${REMOTE_DIR} && node remote-read.mjs`, {
      stdin: JSON.stringify({ url: job.url, steps: job.steps, capture: job.capture, rules, hosts: READ_ONLY_HOSTS, shotPath, waitForText: job.waitForText }),
      timeoutSeconds: 50,
    });
    const lastLine = run.stdout.trim().split("\n").pop() ?? "";
    let parsed;
    try {
      parsed = RemoteResult.safeParse(JSON.parse(lastLine || "null"));
    } catch {
      parsed = undefined;
    }
    if (!parsed?.success) return end({ machineId, reason: `the machine gave no result (exit ${run.exitCode})` });
    const screenshot = parsed.data.screenshot ? await machines.download(machineId, shotPath).catch(() => null) : null;
    return end({ ...parsed.data, machineId, screenshot });
  } catch (err) {
    return end({ machineId, reason: (err as Error).message.split("\n")[0] });
  } finally {
    if (machineId) await machines.remove(machineId).catch((err: Error) => console.log(`[boat] MACHINE LEFT RUNNING ${machineId}: ${err.message}`));
  }
}
