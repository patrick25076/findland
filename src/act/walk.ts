// A slow, one page at a time walk through a booking in the owner's signed in Chrome (the session machine), up to
// the last page and never past it. Every step is one call of this script; nothing runs between calls.
//   node --env-file-if-exists=.env.local --import tsx src/act/walk.ts start
//   node ... src/act/walk.ts goto <https address>      | click "<exact text>" [nth]   | clicksel "<css>"
//   node ... src/act/walk.ts type "<css of a text, phone or email field>" "<text>" | "@phone"
//   node ... src/act/walk.ts look                       | scroll <pixels>              | back | stop
// What it never does: type anything, press a button whose words send, pay or confirm, pass a bot check, or
// show a cookie, a token, a password, an email or a number. Pictures have every input painted over and go to
// /tmp/act-walk/. It works in its OWN tab: the owner's tabs are not touched.
import { mkdir, writeFile } from "node:fs/promises";
import { actMachines } from "@/act/drive";
import { SESSION_KEY } from "@/act/session";
import { ACT_DIR, WARM_CDP_PORT } from "@/act/warm";
import { sharedStore } from "@/store/shared";

const W = "/home/user/walk";

const WALKER = String.raw`
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const W = ${JSON.stringify(W)};
mkdirSync(W, { recursive: true });
const browser = await chromium.connectOverCDP("http://127.0.0.1:${WARM_CDP_PORT}");
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
const HOST = /(^|\.)getyourguide\.com$/;
const BOT = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="captcha"], iframe[src*="datadome"], .g-recaptcha, .h-captcha, .cf-turnstile, #px-captcha';
const CARD = 'input[autocomplete^="cc-"], input[name*="cardnumber" i], input[name*="card_number" i], iframe[src*="stripe"], iframe[src*="adyen"], iframe[name*="card" i], iframe[title*="card" i], iframe[title*="payment" i]';
// Words of a button that ends the booking. These are never pressed here, whatever the call says.
const FINAL = /pay now|pay [€$£]|complete (my |the |your )?(booking|order|purchase)|place (my |your |the )?order|confirm (and pay|booking|order)|book and pay|submit order|reserve and pay|send request/i;
const clean = (t) => String(t || "").replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]").replace(/\+?\d[\d ()-]{6,}\d/g, "[number]").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
let n = 0;
async function snap(id) {
  // No picture while a card field is on the page: card digits could be on screen.
  if ((await page.locator(CARD).count().catch(() => 0)) > 0) return;
  const file = W + "/shot-" + id + ".jpg";
  await page.screenshot({ path: file + ".tmp", type: "jpeg", quality: 60, mask: [page.locator("input, textarea, select")], maskColor: "#1b2430", timeout: 8000 }).then(() => renameSync(file + ".tmp", file)).catch(() => {});
}
async function look() {
  const info = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 3 && r.height > 3 && s.visibility !== "hidden" && s.display !== "none"; };
    const buttons = [...document.querySelectorAll("button, a[href], [role=button], [role=radio], [role=tab], [role=option], label")].filter(vis).map((e) => ({ tag: e.tagName.toLowerCase(), role: e.getAttribute("role") || "", text: (e.innerText || e.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 70), disabled: e.disabled === true || e.getAttribute("aria-disabled") === "true", checked: e.getAttribute("aria-checked") || (e.control && e.control.checked ? "true" : "") })).filter((b) => b.text).slice(0, 70);
    // Inputs: only what each one is for and whether it is empty. Never what is in it.
    const cardish = (e) => /cc-|card|cvc|cvv|expir/i.test((e.autocomplete || "") + " " + (e.name || "") + " " + (e.id || "") + " " + (e.getAttribute("aria-label") || ""));
    const inputs = [...document.querySelectorAll("input, select, textarea")].filter(vis).map((e) => ({ type: e.type || e.tagName.toLowerCase(), name: e.name || "", id: e.id || "", label: ((e.labels && e.labels[0] && e.labels[0].innerText) || e.getAttribute("aria-label") || e.getAttribute("placeholder") || "").replace(/\s+/g, " ").slice(0, 60), required: e.required || e.getAttribute("aria-required") === "true", filled: e.type === "password" || cardish(e) ? "not read" : String(e.value || "").length > 0 })).slice(0, 40);
    return { buttons, inputs, text: document.body.innerText.slice(0, 6000) };
  });
  return { ...info, text: clean(info.text).slice(0, 4500) };
}
async function blocker() {
  if ((await page.locator(BOT).count().catch(() => 0)) > 0) return "a bot check is on the page";
  const t = await page.title().catch(() => "");
  if (/just a moment|security verification|access denied|attention required/i.test(t)) return "a security check page (" + t + ")";
  if (await page.locator('input[type="password"]').first().isVisible().catch(() => false)) return "a password field: the sign in is gone or asked again";
  return null;
}
async function run(cmd, out) {
  const op = cmd.op;
  if (op === "goto") {
    const u = new URL(cmd.arg);
    if (u.protocol !== "https:" || !HOST.test(u.hostname)) throw new Error("only https getyourguide.com addresses");
    await page.goto(u.toString(), { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(3000);
  } else if (op === "click" || op === "clicksel") {
    const loc = op === "click" ? page.getByText(cmd.arg, { exact: true }) : page.locator(cmd.arg);
    const el = loc.nth(cmd.nth || 0);
    if (!(await el.isVisible().catch(() => false))) throw new Error("not visible: " + cmd.arg);
    const words = await el.evaluate((e) => ((e.closest("button, a, [role=button], label") || e).innerText || e.getAttribute("aria-label") || "")).catch(() => "");
    if (FINAL.test(cmd.arg) || FINAL.test(words)) throw new Error("refused: that button ends the booking (" + clean(words).slice(0, 60) + ")");
    await el.scrollIntoViewIfNeeded().catch(() => {});
    await el.click({ timeout: 6000 });
    await page.waitForTimeout(2500);
  } else if (op === "type") {
    // Guest details only, into a plain text or phone field. Never a card, password or one-time code field.
    const el = page.locator(cmd.arg).first();
    const kind = await el.evaluate((e) => (e.type || "") + " " + (e.autocomplete || "") + " " + (e.name || "") + " " + (e.id || "")).catch(() => "");
    if (/password|cc-|card|cvc|cvv|otp|one-time/i.test(kind)) throw new Error("refused: that is not a guest detail field");
    if (!/^(text|tel|email) /.test(kind)) throw new Error("refused: only text, phone and email fields");
    await el.click({ timeout: 5000 });
    await el.fill("");
    await page.keyboard.type(String(cmd.value), { delay: 40 });
    await page.keyboard.press("Tab");
    await page.waitForTimeout(500);
  } else if (op === "links") {
    // Addresses of links on the page whose text or address holds a word, to open a result in this same tab.
    const found = await page.evaluate((w) => [...document.querySelectorAll("a[href]")].filter((a) => (a.href + " " + a.innerText).toLowerCase().includes(w.toLowerCase())).map((a) => a.href.split("#")[0]).slice(0, 6), cmd.arg);
    out.found = found;
  } else if (op === "scroll") {
    await page.mouse.wheel(0, Number(cmd.arg) || 600);
    await page.waitForTimeout(800);
  } else if (op === "back") {
    await page.goBack({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
}
writeFileSync(W + "/ready", String(Date.now()));
for (;;) {
  const f = W + "/cmd.json";
  if (!existsSync(f)) { await new Promise((r) => setTimeout(r, 250)); continue; }
  let cmd;
  try { cmd = JSON.parse(readFileSync(f, "utf8")); unlinkSync(f); } catch { continue; }
  if (cmd.op === "stop") { await page.close().catch(() => {}); await browser.close().catch(() => {}); writeFileSync(W + "/out-" + cmd.id + ".json", JSON.stringify({ ok: true })); process.exit(0); }
  const out = { id: cmd.id, ok: true };
  try {
    const b0 = await blocker();
    if (b0 && cmd.op !== "look" && cmd.op !== "goto") throw new Error("stopped: " + b0);
    await run(cmd, out);
    out.url = page.url().split("#")[0];
    out.title = await page.title();
    out.blocker = await blocker();
    out.card = (await page.locator(CARD).count().catch(() => 0)) > 0;
    if (!out.blocker) Object.assign(out, await look());
    await snap(cmd.id);
  } catch (e) { out.ok = false; out.error = String((e && e.message) || e).split("\n")[0].slice(0, 200); out.url = page.url().split("#")[0]; await snap(cmd.id); }
  writeFileSync(W + "/out-" + cmd.id + ".tmp", JSON.stringify(out));
  renameSync(W + "/out-" + cmd.id + ".tmp", W + "/out-" + cmd.id + ".json");
}
`;

async function main() {
  const [op, ...rest] = process.argv.slice(2);
  const raw = await sharedStore.getCached(SESSION_KEY);
  if (!raw) throw new Error("no session saved: the owner starts one at /live/session");
  const { machineId } = JSON.parse(raw) as { machineId: string };
  const machines = actMachines();
  if (op === "start") {
    await machines.writeFile(machineId, `${ACT_DIR}/walker.mjs`, WALKER);
    await machines.run(machineId, `rm -rf ${W}; mkdir -p ${W}`, { timeoutSeconds: 10 });
    await machines.runDetached(machineId, `cd ${ACT_DIR} && node walker.mjs`);
    const r = await machines.run(machineId, `for i in $(seq 1 60); do [ -f ${W}/ready ] && exit 0; sleep 0.25; done; exit 1`, { timeoutSeconds: 20 });
    console.log(r.exitCode === 0 ? "walker ready, in its own tab" : "walker did not start");
    return;
  }
  const dir = "/tmp/act-walk";
  await mkdir(dir, { recursive: true });
  const id = Date.now();
  // A value "@phone" is the team's own test phone from the environment. It goes into the field and nowhere else.
  const value = rest[1] === "@phone" ? process.env.OWNER_TEST_PHONE : rest[1];
  if (op === "type" && !value) throw new Error("no value to type");
  const cmd = op === "click" ? { op, arg: rest[0], nth: Number(rest[1] || 0) } : op === "type" ? { op, arg: rest[0], value } : { op, arg: rest[0] };
  await machines.writeFile(machineId, `${W}/cmd.json`, JSON.stringify({ ...cmd, id }));
  if (op === "stop") return console.log("walker stopped");
  if (op === "type") console.log("typing a guest detail into", rest[0]);
  let out: Record<string, unknown> | null = null;
  for (let i = 0; i < 90 && !out; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const r = await machines.run(machineId, `cat ${W}/out-${id}.json 2>/dev/null`, { timeoutSeconds: 10 }).catch(() => null);
    if (r?.stdout.trim().startsWith("{")) out = JSON.parse(r.stdout);
  }
  if (!out) return console.log("no answer from the walker in 45 s");
  const n = String(Math.floor((id / 1000) % 100000)).padStart(5, "0");
  const jpg = await machines.download(machineId, `${W}/shot-${id}.jpg`).catch(() => null);
  if (jpg) await writeFile(`${dir}/${n}-${op}.jpg`, jpg);
  const { buttons, inputs, text, ...head } = out as { buttons?: unknown[]; inputs?: unknown[]; text?: string };
  console.log(JSON.stringify(head));
  if (op === "links") return;
  if (op === "look" || op === "goto" || op === "click" || op === "clicksel" || op === "scroll" || op === "back") {
    const lim = Number(process.env.WALK_TEXT ?? 1400);
    console.log("TEXT:", (text ?? "").slice(0, lim));
    console.log("CLICKABLE:", JSON.stringify((buttons as { text: string; disabled: boolean; checked: string; role: string }[]).map((b) => `${b.text}${b.disabled ? " (disabled)" : ""}${b.checked ? ` [checked=${b.checked}]` : ""}`).slice(0, 45)));
    console.log("INPUTS:", JSON.stringify(inputs));
  }
  if (jpg) console.log(`picture: ${dir}/${n}-${op}.jpg`);
}
void main().then(() => process.exit(0));
