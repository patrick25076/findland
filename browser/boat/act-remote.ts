import { ACT_BLOCKERS, blockedField, freeTerms, isExpectedFinal, riskyClick, withoutGuest } from "./act-guard";

// THE BOOKING RUN, the part that lives inside the boat machine. One process, one Chrome on the machine's desktop.
// It walks a recipe (a list of steps with a check after each), STOPS before the final button and waits.
// The final button is pressed only when a confirm command arrives that carries this run's own token, inside
// the 10 minutes of the yes, and never twice. Our server talks to it through files in its folder:
//   state.json   what it did so far (no guest details), rewritten after every step
//   latest.jpg   the page, once a second
//   cmd.json     confirm, cancel, or the answer to a question about a page that differs from the recipe

export type ActCheck = { selector?: string; urlHas?: string; urlNot?: string };
export type ActStep =
  | { do: "goto"; url: string; say: string; check?: ActCheck }
  | { do: "click"; selector: string; say: string; check?: ActCheck; optional?: boolean }
  | { do: "type" | "fill" | "select"; selector: string; value: string; say: string; optional?: boolean }
  | { do: "wait"; check: ActCheck; say: string }
  | { do: "card"; say: string }
  | { do: "search"; home: string; input: string; query: string; link: string; tourId: string; say: string }
  | { do: "count"; open: string; field: string; up: string; down: string; apply: string; value: string; then?: { unless: string; click: string }; say: string };

export type ActRecipe = {
  /** The steps up to the last page. Values in {braces} are filled from the job. */
  steps: ActStep[];
  /** Where the facts for the human's yes are read from on the last page. All selectors. */
  read: { operator?: string; tour?: string; selection?: string; prices?: string; total?: string; payNow?: string; terms?: string[] };
  /** Words that must be on the last page, or nothing is pressed: the date and the number of people that were asked for. */
  expect?: string[];
  /** The one button that sends the booking, and the words it must show. */
  final: { selector: string; text: string };
  /** How the page looks after the booking went through, and where the proof is. */
  after: { check: ActCheck; text?: string; number?: string; cancelLink?: string };
};

export type ActJob = {
  dir: string;
  recipe: ActRecipe;
  /** Every value the browser may type. Keys starting with guest_ are the guest's details. */
  values: Record<string, string>;
  /** The only sites the tab may open. */
  hosts: string[];
  confirmToken: string;
  yesSeconds: number;
  driveSeconds: number;
  typeDelayMs: number;
  /** A kept Chrome profile (a signed in session). Without it a fresh profile is used and wiped. */
  profileDir?: string;
  /** A warm machine already runs Chrome with this debugging port, on its own empty profile. The script joins it. */
  cdpPort?: number;
  /** The signed in session of the owner: the run works in a tab of its own and leaves his tabs and his browser alone. */
  ownTab?: boolean;
  /** This site may be paid with the owner's card saved on this machine: the card form is not a reason to stop, and the page is painted over. */
  card?: boolean;
  cardFile?: string;
  /** Record the browser window as a screen recording on the machine (frames only, each checked to have the card and contact details hidden). */
  record?: boolean;
};

export type ActRemoteState = {
  /** The machine's own clock when the newest picture was taken, in ms. Shown as the age of the picture. */
  shotAt?: number;
  status: "working" | "needs_your_yes" | "confirming" | "booked" | "handed_over" | "failed" | "cancelled" | "expired";
  steps: { t: number; text: string; shot?: string }[];
  reason?: string;
  pressed?: boolean;
  yesBy?: number;
  driveMs: number;
  updatedAt: number;
  ask?: { id: number; want: string; kind: string; elements: { i: number; tag: string; type: string; name: string; id: string; label: string; text: string }[] };
  summary?: {
    operator: string;
    tour: string;
    selection: string;
    prices: string;
    total: string;
    payNow: string;
    cancellation: { found: boolean; quotes: string[]; against: string[] };
    finalButton: string;
    pageUrl: string;
  };
  cardFields?: Record<string, string>;
  confirmation?: { text: string; number: string | null; cancelUrl: string | null; pageUrl: string; howToCancel: string[] };
};

/** The script for the machine. The guard's source goes with it, so the same rules run there. */
export function actRemoteScript(): string {
  return [
    "// Runs INSIDE the boat machine: node act-remote.mjs < job.json",
    'import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";',
    'import { chromium } from "playwright-core";',
    "const __name = (f) => f;",
    `const BLOCKERS = ${JSON.stringify(ACT_BLOCKERS)};`,
    `const blockedField = ${blockedField.toString()};`,
    `const freeTerms = ${freeTerms.toString()};`,
    `const isExpectedFinal = ${isExpectedFinal.toString()};`,
    `const riskyClick = ${riskyClick.toString()};`,
    `const withoutGuest = ${withoutGuest.toString()};`,
    `const COVER_SCRIPT = ${JSON.stringify(COVER_SCRIPT)};`,
    REMOTE_MAIN,
  ].join("\n");
}


// The card is hidden ON the machine, inside the page itself, before it is typed and before any picture or live frame can show
// it: the four card fields (the payment provider's frames and the name field) are made invisible and a small "card hidden"
// label sits in their place, and the guest's email and phone are made invisible wherever they show. The rest of the page,
// the tour, the date, the people, the total, Pay later, the cancellation words and the button, stays as the room should see it.
// The page script never reads a field's value and never sends anything out. window.__flHidden() says whether it holds.
const COVER_SCRIPT = String.raw`(function(){
  if (window.top !== window) return;
  var sid = "__findland_cover_style";
  var FIELDS = 'input[id*="cardholder"],input[autocomplete^="cc-"],input[type="email"],input[type="tel"],input[name*="mail" i],input[name*="phone" i],input[autocomplete="email"],input[autocomplete="tel"]';
  var CSS = 'iframe[src*="hosted-input"]{opacity:0!important}' +
    '*:has(> iframe[src*="hosted-input"]){position:relative!important}' +
    '*:has(> iframe[src*="hosted-input"])::after{content:"card hidden";position:absolute;left:0;top:0;right:0;bottom:0;z-index:5;background:#0b0f17;color:#f3f4f1;font:600 14px system-ui,sans-serif;display:flex;align-items:center;padding-left:12px;pointer-events:none}' +
    FIELDS + '{color:transparent!important;-webkit-text-security:disc!important;caret-color:transparent!important;background:#0b0f17!important}' +
    '[data-fl-hide]{color:transparent!important;background:#0b0f17!important;text-shadow:none!important;border-color:transparent!important}';
  var sensitive = function () { return /\/(pay|checkout|booking|confirmation)/.test(location.pathname); };
  var re = /[\w.+-]+@[\w-]+\.[\w.-]+|\+?\d[\d ()-]{6,}\d/;
  function markIn(root) {
    var n = 0;
    if (!root) return n;
    if (root.nodeType === 3) root = root.parentElement;
    if (!root || root.nodeType !== 1) return n;
    var list = [root];
    var d = root.getElementsByTagName("*");
    for (var i = 0; i < d.length; i++) list.push(d[i]);
    for (var j = 0; j < list.length; j++) {
      var e = list[j];
      if (e.hasAttribute("data-fl-hide")) continue;
      for (var c = e.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 && c.nodeValue && c.nodeValue.length < 90 && re.test(c.nodeValue)) { e.setAttribute("data-fl-hide", "1"); n++; break; }
      }
    }
    return n;
  }
  function style() {
    var root = document.documentElement;
    if (!root || document.getElementById(sid)) return;
    var st = document.createElement("style");
    st.id = sid;
    st.textContent = CSS;
    root.appendChild(st);
  }
  function tick() {
    style();
    if (sensitive() && document.body) markIn(document.body);
  }
  window.__flHidden = function () {
    if (!sensitive()) return true;
    if (!document.getElementById(sid)) return false;
    if (document.body && markIn(document.body) > 0) return false;
    var fr = document.querySelectorAll('iframe[src*="hosted-input"]');
    for (var i = 0; i < fr.length; i++) if (getComputedStyle(fr[i]).opacity !== "0") return false;
    var ins = document.querySelectorAll(FIELDS);
    for (var j = 0; j < ins.length; j++) if (getComputedStyle(ins[j]).color !== "rgba(0, 0, 0, 0)") return false;
    return true;
  };
  // A new piece of the page is hidden in the same moment it appears, before the browser paints it.
  new MutationObserver(function (ms) {
    if (!sensitive()) return;
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.type === "characterData") markIn(m.target);
      for (var k = 0; k < m.addedNodes.length; k++) markIn(m.addedNodes[k]);
    }
  }).observe(document, { childList: true, subtree: true, characterData: true });
  ["pushState", "replaceState"].forEach(function (f) {
    var o = history[f];
    history[f] = function () { var r = o.apply(this, arguments); tick(); return r; };
  });
  window.addEventListener("popstate", tick);
  setInterval(tick, 40);
  tick();
})();`;

// No template literals in here: this text is sent as it is.
const REMOTE_MAIN = String.raw`
const job = JSON.parse(readFileSync(0, "utf8"));
const { dir, recipe, values, hosts, confirmToken } = job;
mkdirSync(dir, { recursive: true });
const profileDir = job.profileDir || dir + "/profile";
const t0 = Date.now();
const S = { status: "working", steps: [], driveMs: 0, updatedAt: 0 };
const guestValues = Object.keys(values).filter((k) => k.startsWith("guest_")).map((k) => values[k]);
const safeValues = Object.fromEntries(Object.entries(values).filter(([k]) => !k.startsWith("guest_")));
const put = (text, map) => String(text).replace(/\{(\w+)\}/g, (all, k) => (k in map ? map[k] : all));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const allowed = (u) => { try { if (new URL(u).protocol !== "https:") return false; } catch { return false; } return hosts.includes(hostOf(u)); };
const clean = (t) => withoutGuest(t, guestValues);
// The pictures we keep never show what the guest typed: the fields are painted over, and so is any text that repeats a detail.
const maskSelectors = recipe.steps.filter((s) => s.selector && /\{guest_/.test(s.value || "")).map((s) => s.selector);
const masks = () => {
  const m = maskSelectors.map((s) => page.locator(s));
  for (const v of guestValues) { const t = String(v || "").trim(); if (t.length >= 3) m.push(page.getByText(t.slice(0, 60))); }
  // The name also shows alone, for example in the page header of a signed in site.
  for (const w of String(values.guest_name || "").split(/\s+/)) if (w.length >= 4) m.push(page.getByText(w, { exact: true }));
  return m;
};

let driveFrom = Date.now();
const driving = () => S.status === "working" || S.status === "confirming";
function save() {
  if (driveFrom) { S.driveMs += Date.now() - driveFrom; driveFrom = driving() ? Date.now() : 0; }
  else if (driving()) driveFrom = Date.now();
  S.updatedAt = Date.now();
  writeFileSync(dir + "/state.tmp", JSON.stringify(S));
  renameSync(dir + "/state.tmp", dir + "/state.json");
}
function takeCmd() {
  const f = dir + "/cmd.json";
  if (!existsSync(f)) return null;
  try { const c = JSON.parse(readFileSync(f, "utf8")); unlinkSync(f); return c; } catch { return null; }
}
class Stop extends Error { constructor(status, reason) { super(reason); this.status = status; } }

save();
let ctx = null;
let joined = null;
let page = null;
let shooting = false;
const bankFrame = () => page.frames().some((f) => { const u = f.url(); return u && !/getyourguide\.com|primer\.io|pay\.google|usercentrics|recaptcha|about:blank/.test(u); });
let rec = null;
// A screen recording of the tab, made on the machine: the browser's own frames, as often as the page changes (a screencast).
// A frame of a payment page is kept only if the page confirms in that moment that the card and the contact details are hidden;
// no frame is kept while the bank's own step is on the page. The card is never recorded: it is hidden at the source.
async function startRecording() {
  const rdir = dir + "/rec";
  rmSync(rdir, { recursive: true, force: true });
  mkdirSync(rdir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const times = [];
  let n = 0;
  let dropped = 0;
  cdp.on("Page.screencastFrame", async (f) => {
    try {
      let ok = true;
      if (bankFrame()) ok = false;
      else if (/\/(pay|checkout|booking|confirmation)/.test(new URL(page.url()).pathname)) {
        ok = job.card !== true || (await page.evaluate(() => (typeof window.__flHidden === "function" ? window.__flHidden() : false)).catch(() => false)) === true;
      }
      if (ok) {
        n++;
        writeFileSync(rdir + "/f" + String(n).padStart(5, "0") + ".jpg", Buffer.from(f.data, "base64"));
        times.push(n + " " + Math.round(f.metadata.timestamp * 1000));
      } else dropped++;
    } catch {}
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await page.bringToFront().catch(() => {});
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 75, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  rec = {
    stop: async () => {
      await cdp.send("Page.stopScreencast").catch(() => {});
      await sleep(300);
      writeFileSync(rdir + "/times.txt", times.join("\n") + "\n");
      writeFileSync(rdir + "/info.txt", "kept " + n + " dropped " + dropped + "\n");
    },
  };
}
let panelJpeg = null;
// The plain "Payment step, hidden" picture, used for a frame whose hiding cannot be confirmed.
async function makePanel() {
  try {
    const tmp = await ctx.newPage();
    await tmp.setContent('<body style="margin:0;background:#0b0f17;color:#f3f4f1;font:600 44px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh">Payment step, hidden</body>');
    panelJpeg = await tmp.screenshot({ type: "jpeg", quality: 60 });
    await tmp.close();
  } catch {}
}
const shot = async (name, quality) => {
  if (!page || shooting) return false;
  // The bank's own approval step may show card details: no picture is taken while it is on the page.
  if (bankFrame()) return false;
  shooting = true;
  try {
    const path = new URL(page.url()).pathname;
    const sensitive = /\/(pay|checkout|booking|confirmation)/.test(path);
    // Before a frame of a payment page leaves the machine, the page must confirm that the card and the contact details are hidden.
    // If that cannot be confirmed, this one frame is the plain panel.
    const safe = !sensitive || job.card !== true || (await page.evaluate(() => (typeof window.__flHidden === "function" ? window.__flHidden() : false)).catch(() => false)) === true;
    if (!safe) {
      if (!panelJpeg) return false;
      writeFileSync(dir + "/" + name + ".tmp.jpg", panelJpeg);
    } else {
      await page.screenshot({ path: dir + "/" + name + ".tmp.jpg", type: "jpeg", quality: quality || 50, timeout: 3000, mask: masks(), maskColor: "#1b2430" });
    }
    renameSync(dir + "/" + name + ".tmp.jpg", dir + "/" + name + ".jpg");
    if (name === "latest") { S.shotAt = Date.now(); save(); }
    return true;
  } catch { return false; } finally { shooting = false; }
};
const ticker = setInterval(() => { void shot("latest", 55); }, 250);

async function say(text) {
  const n = S.steps.length + 1;
  const line = { t: Math.round((Date.now() - t0) / 100) / 10, text: withoutGuest(put(text, safeValues), guestValues) };
  await sleep(250);
  for (let i = 0; i < 4 && shooting; i++) await sleep(120);
  if (n <= 24 && (await shot("step-" + n, 55))) line.shot = "step-" + n;
  S.steps.push(line);
  save();
}

async function blocker() {
  for (const kind of ["captcha", "login", "code", "card"]) {
    if (kind === "card" && job.card) continue;
    const all = page.locator(BLOCKERS[kind]);
    const n = Math.min(await all.count().catch(() => 0), 6);
    for (let i = 0; i < n; i++) {
      const el = all.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const box = await el.boundingBox().catch(() => null);
      const src = (await el.getAttribute("src").catch(() => "")) || "";
      // The small badge of an invisible check is on many pages and asks nothing of the visitor.
      if (kind === "captcha" && (!box || box.width < 60 || box.height < 40 || /size=invisible/.test(src))) continue;
      return kind;
    }
  }
  return null;
}
const WORDS = {
  captcha: "The page asks to prove a human is there (a bot check). We do not solve those. You can go on yourself in the live window",
  login: "The page asks for a login. We never type a password. You can sign in yourself in the live window",
  code: "The page asks for a one time code. You can type it yourself in the live window",
  card: "The page asks for a card number. We never type or read a card. You can finish yourself in the live window",
};
async function guardPage() {
  if (S.driveMs + (driveFrom ? Date.now() - driveFrom : 0) > job.driveSeconds * 1000) throw new Stop("failed", "The run used its " + Math.round(job.driveSeconds / 60) + " minutes of browser time and stopped. Nothing was sent");
  const cmd = takeCmd();
  if (cmd && cmd.do === "cancel") throw new Stop("cancelled", "Stopped because you asked. Nothing was sent");
  if (!allowed(page.url()) && page.url() !== "about:blank") throw new Stop("failed", "The page sent the browser to a site that is not on the approved list. Nothing was sent");
  const kind = await blocker();
  if (kind) throw new Stop("handed_over", WORDS[kind]);
  // A security check page that holds no recognisable widget in its own page: its title or its words say it.
  const title = await page.title().catch(() => "");
  if (/just a moment|security verification|attention required|access denied/i.test(title) || (await page.getByText("Performing security verification").first().isVisible().catch(() => false))) throw new Stop("handed_over", WORDS.captcha);
}

async function passes(check, ms) {
  if (!check) return true;
  const until = Date.now() + (ms || 8000);
  for (;;) {
    let ok = true;
    if (check.urlHas && !page.url().includes(check.urlHas)) ok = false;
    if (check.urlNot && page.url().includes(check.urlNot)) ok = false;
    if (ok && check.selector && !(await page.locator(check.selector).first().isVisible().catch(() => false))) ok = false;
    if (ok) return true;
    if (Date.now() > until) return false;
    await sleep(200);
  }
}

async function outline() {
  return page.evaluate(() => {
    const out = [];
    let n = 0;
    for (const e of document.querySelectorAll("input,select,textarea,button,a[href],[role=button],[role=option],[role=gridcell],[role=radio],[role=checkbox]")) {
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const st = getComputedStyle(e);
      if (st.visibility === "hidden" || st.display === "none") continue;
      const field = ["INPUT", "TEXTAREA", "SELECT"].includes(e.tagName);
      e.setAttribute("data-act-el", String(n));
      out.push({
        i: n, tag: e.tagName.toLowerCase(), type: e.getAttribute("type") || "", name: e.getAttribute("name") || "", id: e.id || "",
        label: (e.getAttribute("aria-label") || (e.closest("label") ? e.closest("label").innerText : "") || e.getAttribute("placeholder") || "").replace(/\s+/g, " ").slice(0, 80),
        text: field ? "" : (e.innerText || "").replace(/\s+/g, " ").slice(0, 80),
      });
      if (++n >= 120) break;
    }
    return out;
  });
}

// The page differs from the recipe: ask our server which element is meant. It may pick one or say none.
async function askWhich(step, id) {
  S.ask = { id, want: put(step.say, safeValues), kind: step.do, elements: (await outline()).map((e) => ({ ...e, text: clean(e.text), label: clean(e.label) })) };
  save();
  const until = Date.now() + 30000;
  let pick = null;
  while (Date.now() < until) {
    const cmd = takeCmd();
    if (cmd && cmd.do === "cancel") throw new Stop("cancelled", "Stopped because you asked. Nothing was sent");
    if (cmd && cmd.do === "answer" && cmd.id === id) { pick = cmd.pick; break; }
    await sleep(300);
  }
  const asked = S.ask;
  delete S.ask;
  save();
  if (pick === null || pick === undefined) return null;
  const el = asked.elements.find((e) => e.i === pick);
  if (!el) return null;
  // A model never picks a button that sends, pays or confirms. Only the recipe knows the final button, and only a yes presses it.
  if (step.do === "click" && (riskyClick(el.text + " " + el.label) || isExpectedFinal(el.text, recipe.final.text))) return null;
  return page.locator('[data-act-el="' + pick + '"]').first();
}

async function find(step, id) {
  const loc = page.locator(step.selector).first();
  try { await loc.waitFor({ state: "visible", timeout: 6000 }); return { loc, byModel: false }; } catch {}
  if (step.optional) return null;
  // A model may say which field is meant. It never chooses what to click.
  const picked = step.do === "click" ? null : await askWhich(step, id);
  if (!picked) throw new Stop("failed", "The page differs from the recipe at the step \"" + put(step.say, safeValues) + "\". Nothing was sent");
  return { loc: picked, byModel: true };
}

async function fieldOf(loc) {
  return loc.evaluate((e) => ({
    tag: e.tagName.toLowerCase(), type: e.getAttribute("type") || "", name: e.getAttribute("name") || "", id: e.id || "",
    autocomplete: e.getAttribute("autocomplete") || "", placeholder: e.getAttribute("placeholder") || "",
    label: (e.getAttribute("aria-label") || (e.closest("label") ? e.closest("label").innerText : "") || "").slice(0, 120),
  }));
}


// The card helper. It reads the saved card file on this machine, types the four fields into the payment form through the
// browser, and says only yes or no for each field. It never reads a field back, and the values are added to the list of
// things that are cut out of every line and picture, so they cannot reach a log or a picture by mistake.
async function typeCard(step) {
  let c = null;
  try { c = JSON.parse(readFileSync(job.cardFile || "/home/user/card/card.json", "utf8")); } catch {}
  if (!c || !c.number) throw new Stop("failed", "No card is saved on this machine. The owner saves one with Card for tonight. Nothing was sent");
  // The card fields must be invisible on the page before the first digit goes in. If that cannot be confirmed, nothing is typed.
  let hidden = false;
  for (let i = 0; i < 30 && !hidden; i++) {
    hidden = (await page.evaluate(() => (typeof window.__flHidden === "function" ? window.__flHidden() : false)).catch(() => false)) === true;
    if (!hidden) await sleep(100);
  }
  if (!hidden) { c = null; throw new Stop("failed", "The card fields could not be hidden on the page, so nothing was typed. Nothing was sent"); }
  for (const k of ["number", "expiry", "cvc", "name"]) guestValues.push(String(c[k] || ""));
  const frameFor = (word) => page.frames().find((f) => {
    if (!/primer\.io\/.*hosted-input/.test(f.url())) return false;
    try { return new RegExp(word, "i").test(Buffer.from(f.url().split("#")[1] || "", "base64").toString()); } catch { return false; }
  });
  const done = {};
  const put1 = async (key, word, value) => {
    try {
      const f = frameFor(word);
      if (!f) { done[key] = "no"; return; }
      const box = f.locator("input").first();
      await box.waitFor({ state: "visible", timeout: 6000 });
      await box.click({ timeout: 4000 });
      await page.keyboard.type(value, { delay: 25 });
      done[key] = "yes";
    } catch { done[key] = "no"; }
  };
  await put1("number", "cardNumber", String(c.number));
  await put1("expiry", "expiryDate", String(c.expiry));
  await put1("cvc", "cvv", String(c.cvc));
  try {
    const n = page.locator("#primer-checkout-card-cardholder-name-input").first();
    await n.waitFor({ state: "visible", timeout: 6000 });
    await n.click({ timeout: 4000 });
    await page.keyboard.type(String(c.name), { delay: 25 });
    done.name = "yes";
  } catch { done.name = "no"; }
  c = null;
  S.cardFields = done;
  if (Object.values(done).some((v) => v !== "yes")) throw new Stop("handed_over", "The card helper could not fill every field (" + Object.entries(done).map(([k, v]) => k + " " + v).join(", ") + "). You can finish yourself in the live window");
  return say(step.say + " (" + Object.entries(done).map(([k, v]) => k + ": " + v).join(", ") + ")");
}

async function runStep(step, id) {
  await guardPage();
  if (step.do === "goto") {
    const url = put(step.url, safeValues);
    if (!allowed(url)) throw new Stop("failed", "The booking page is not on the approved list. Nothing was sent");
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    await guardPage();
    if (!(await passes(step.check, 12000))) throw new Stop("failed", "The booking page did not load as the recipe expects. Nothing was sent");
    return say(step.say);
  }
  if (step.do === "search") {
    // The way a person would: the home page, the search typed at a pace the eye can follow, the results, the tour opened.
    // 10 seconds in all. If the tour is not found by then, the tour address is opened directly by the next step. No second try.
    const t0 = Date.now();
    const left = () => Math.max(800, 10000 - (Date.now() - t0));
    let found = false;
    try {
      if (!allowed(step.home)) throw new Error("not allowed");
      await page.goto(step.home, { waitUntil: "domcontentloaded", timeout: Math.min(12000, left()) });
      await guardPage();
      await say("Opened the GetYourGuide home page");
      const box = page.locator(step.input).first();
      await box.waitFor({ state: "visible", timeout: Math.min(6000, left()) });
      await box.click({ timeout: 3000 });
      await box.pressSequentially(step.query, { delay: 45 });
      await say("Typed the search: " + step.query);
      await sleep(250);
      await box.press("Enter");
      const link = page.locator(step.link).first();
      await link.waitFor({ state: "visible", timeout: left() });
      await guardPage();
      await say("The results are showing");
      await sleep(500);
      await link.evaluate((e) => e.removeAttribute("target"));
      await link.click({ timeout: 4000 });
      await page.waitForURL((u) => u.href.includes(step.tourId), { timeout: left() });
      found = true;
      await say("Opened the tour from the results");
    } catch (e) {
      if (e instanceof Stop) throw e;
    }
    if (!found) await say("The search did not find the tour in 10 seconds, so the tour address is opened directly");
    return;
  }
  if (step.do === "count") {
    // A counter (the number of adults): open it, press plus or minus until the field shows the number asked for, apply.
    const want = parseInt(put(step.value, values), 10);
    if (!(want >= 1 && want <= 12)) throw new Stop("failed", "The number of people is not clear. Nothing was sent");
    await page.locator(step.open).first().click({ timeout: 6000 });
    const field = page.locator(step.field).first();
    await field.waitFor({ state: "visible", timeout: 6000 });
    for (let i = 0; i < 14; i++) {
      const cur = parseInt(await field.inputValue().catch(() => "0"), 10);
      if (cur === want) break;
      await page.locator(cur < want ? step.up : step.down).first().click({ timeout: 4000 });
      await sleep(120);
    }
    if (parseInt(await field.inputValue().catch(() => "0"), 10) !== want) throw new Stop("failed", "The page would not show " + want + " people. Nothing was sent");
    await page.locator(step.apply).first().click({ timeout: 6000 });
    await sleep(700);
    if (step.then && !(await page.locator(step.then.unless).first().isVisible().catch(() => false))) await page.locator(step.then.click).first().click({ timeout: 6000 }).catch(() => {});
    return say(step.say);
  }
  if (step.do === "card") {
    if (!job.card) throw new Stop("failed", "This run may not type a card. Nothing was sent");
    return typeCard(step);
  }
  if (step.do === "wait") {
    if (!(await passes(step.check, 12000))) throw new Stop("failed", "The page did not show what the recipe expects after \"" + put(step.say, safeValues) + "\". Nothing was sent");
    return say(step.say);
  }
  const found = await find(step, id);
  if (!found) return;
  const { loc, byModel } = found;
  const note = byModel ? " (the page differs from the recipe here: a model chose the element, the value is still yours)" : "";
  if (step.do === "click") {
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    await loc.click({ timeout: 6000 });
    if (!(await passes(step.check, 10000))) throw new Stop("failed", "The page did not show what the recipe expects after \"" + put(step.say, safeValues) + "\". Nothing was sent");
    return say(step.say + note);
  }
  const value = put(step.value, values);
  if (value === "" || /\{\w+\}/.test(value)) { if (step.optional) return; throw new Stop("failed", "A detail the form needs was not given: " + put(step.say, safeValues)); }
  const why = blockedField(await fieldOf(loc));
  if (why) throw new Stop("handed_over", "The form has " + why + " here. We never type into one. You can finish yourself in the live window");
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  if (step.do === "select") await loc.selectOption(value).catch(() => loc.selectOption({ label: value }));
  else if (step.do === "fill") await loc.fill(value);
  else { await loc.click({ timeout: 4000 }).catch(() => {}); await loc.fill(""); await loc.pressSequentially(value, { delay: job.typeDelayMs, timeout: 30000 }); }
  const got = await loc.inputValue().catch(() => null);
  if (got !== null && step.do !== "select" && got.trim() !== value.trim()) throw new Stop("failed", "A field did not take the value at \"" + put(step.say, safeValues) + "\". Nothing was sent");
  return say(step.say + note);
}

const textOf = async (selector, max) => {
  if (!selector) return "";
  const t = await page.locator(selector).first().innerText({ timeout: 2500 }).catch(() => "");
  return t.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, max || 500);
};

async function readSummary() {
  const r = recipe.read;
  let terms = "";
  for (const sel of r.terms || []) terms += (await textOf(sel, 1500)) + "\n";
  if (!terms.trim()) terms = await textOf("body", 20000);
  // What was asked for must be what the page shows. If not, nothing is pressed, whatever the page was set to.
  if (recipe.expect) {
    const page_text = (await textOf("body", 30000)).toLowerCase();
    for (const e of recipe.expect) {
      const want = put(e, safeValues).toLowerCase();
      if (!page_text.includes(want)) throw new Stop("handed_over", "The page does not show \"" + put(e, safeValues) + "\", which is what was asked for, so we will not press the last button. You can look and finish yourself in the live window");
    }
  }
  const finalText = await textOf(recipe.final.selector, 120);
  if (!isExpectedFinal(finalText, recipe.final.text)) throw new Stop("handed_over", "The last button on the page is not the one the recipe knows, so we will not press it. You can finish yourself in the live window");
  return {
    operator: clean(await textOf(r.operator, 160)), tour: clean(await textOf(r.tour, 200)), selection: clean(await textOf(r.selection, 400)),
    prices: clean(await textOf(r.prices, 600)), total: clean(await textOf(r.total, 160)), payNow: clean(await textOf(r.payNow, 400)),
    cancellation: freeTerms(clean(terms)), finalButton: finalText, pageUrl: page.url().split("?")[0],
  };
}

async function pressFinal() {
  await guardPage();
  const btn = page.locator(recipe.final.selector).first();
  if (!isExpectedFinal(await textOf(recipe.final.selector, 120), recipe.final.text)) throw new Stop("handed_over", "The last button changed since you were asked, so we did not press it. You can finish yourself in the live window");
  // The yes was for what the page showed at the stop. If that changed, nothing is pressed and the human is asked again.
  const now = await readSummary();
  if (["prices", "total", "selection", "payNow", "pageUrl"].some((k) => now[k] !== S.summary[k])) {
    S.summary = now;
    S.yesBy = Date.now() + job.yesSeconds * 1000;
    await shot("review", 60);
    await say("The page changed since you were asked, so nothing was pressed. Look again and say yes again");
    return;
  }
  // Written down before the click: this run never presses the final button a second time.
  S.pressed = true;
  S.status = "confirming";
  save();
  await btn.scrollIntoViewIfNeeded().catch(() => {});
  await btn.click({ timeout: 8000 });
  await say("Pressed \"" + recipe.final.text + "\" after your yes");
  if (!(await passes(recipe.after.check, 25000))) {
    if (job.card) {
      // A bank approval may be asked for (an app, a text). The owner approves it on his phone. We wait, we do not get round it.
      await say("The confirmation did not show yet. If your bank asks for an approval, approve it on your phone. Waiting up to 3 minutes");
      const until = Date.now() + 180000;
      let went = false;
      let words = [];
      while (Date.now() < until) {
        if (await passes(recipe.after.check, 1500)) { went = true; break; }
        words = (await textOf("body", 20000)).split("\n").map((l) => l.trim()).filter((l) => /declin|refus|failed|not accepted|invalid|could not|unable|insufficient|try (again|another)|error/i.test(l)).slice(0, 3);
        if (words.length && Date.now() > until - 170000) break;
      }
      if (!went) throw new Stop("handed_over", "The final button was pressed but no confirmation showed." + (words.length ? " The page says: " + words.map((w) => '"' + w.slice(0, 160) + '"').join(" ") : " The page shows no error text.") + " Look at the live window before you do anything else. We will not press it again");
    } else {
      throw new Stop("handed_over", "The final button was pressed but the confirmation page did not show. Look at the live window before you do anything else. We will not press it again");
    }
  }
  await sleep(600);
  // Some sites show "Booking your activity..." for a moment first: the reference comes after it.
  for (let i = 0; i < 40 && /booking your activity|processing/i.test(await textOf("body", 3000)); i++) await sleep(1000);
  const text = await textOf(recipe.after.text || "body", 1800);
  let number = null;
  if (recipe.after.number) { const m = text.match(new RegExp(recipe.after.number, "i")); if (m) number = m[1] || m[0]; }
  let cancelUrl = null;
  const links = page.locator(recipe.after.cancelLink || 'a[href*="cancel" i]');
  if ((await links.count().catch(() => 0)) > 0) {
    const href = await links.first().evaluate((a) => a.href).catch(() => null);
    if (href && /^https:/.test(href)) cancelUrl = href;
  }
  await shot("confirmation", 60);
  S.confirmation = { text: clean(text), number, cancelUrl, pageUrl: page.url().split("?")[0], howToCancel: freeTerms(clean(await textOf("body", 20000))).quotes };
  S.status = "booked";
  await say("Read the confirmation page");
}

async function end() {
  clearInterval(ticker);
  if (rec) await rec.stop().catch(() => {});
  for (let i = 0; i < 10 && shooting; i++) await sleep(100);
  // A run in the owner's browser closes only its own tab. The browser stays open and signed in.
  if (job.ownTab && page) await page.close().catch(() => {});
  if (joined) await joined.close().catch(() => {});
  else if (ctx) await ctx.close().catch(() => {});
  // The guest's details were typed into this profile's pages. Nothing of it stays, unless it is a kept signed in session.
  if (!job.profileDir) rmSync(job.cdpPort ? dir + "/chrome-profile" : profileDir, { recursive: true, force: true });
  save();
}

try {
  if (job.cdpPort) {
    // The warm machine opened a plain Chrome before the job came. This joins it, so no time goes on starting a browser.
    joined = await chromium.connectOverCDP("http://127.0.0.1:" + job.cdpPort);
    ctx = joined.contexts()[0];
  } else {
    ctx = await chromium.launchPersistentContext(profileDir, {
      channel: "chrome",
      headless: false,
      viewport: null,
      env: { ...process.env, DISPLAY: ":0" },
      // A plain Chrome. No flags that hide automation, no changed identity.
      args: ["--no-first-run", "--no-default-browser-check", "--window-position=0,0", "--window-size=1920,1080", "--start-maximized"],
    });
  }
  ctx.setDefaultTimeout(8000);
  // A run in the owner's browser starts with one clean tab: old GetYourGuide tabs of earlier runs are closed. Any other tab (his Card for tonight page, his own pages) is left alone.
  if (job.ownTab) for (const old of ctx.pages()) { try { if (/(^|\.)getyourguide\.com$/.test(new URL(old.url()).hostname)) await old.close(); } catch {} }
  page = job.ownTab ? await ctx.newPage() : (ctx.pages()[0] || (await ctx.newPage()));
  if (job.card) await page.addInitScript(COVER_SCRIPT);
  // The tab stays on the approved sites. Anything the page opens in a new tab is closed.
  await ctx.route("**/*", (route) => {
    const r = route.request();
    if (r.isNavigationRequest() && r.frame() === page.mainFrame() && r.url().startsWith("http") && !allowed(r.url())) return route.abort();
    return route.continue();
  });
  if (job.card) await makePanel();
  if (job.record) await startRecording().catch(() => {});
  if (!job.ownTab) ctx.on("page", (p) => { if (p !== page) p.close().catch(() => {}); });

  for (let i = 0; i < recipe.steps.length; i++) await runStep(recipe.steps[i], i);
  await guardPage();
  S.summary = await readSummary();
  await shot("review", 60);
  S.yesBy = Date.now() + job.yesSeconds * 1000;
  S.status = "needs_your_yes";
  await say("Stopped on the last page. Nothing is sent until you say yes");

  while (S.status === "needs_your_yes") {
    if (Date.now() > S.yesBy) throw new Stop("expired", "No yes came within " + Math.round(job.yesSeconds / 60) + " minutes, so the browser was closed. Nothing was sent");
    const cmd = takeCmd();
    if (cmd && cmd.do === "cancel") throw new Stop("cancelled", "Stopped because you asked. Nothing was sent");
    if (cmd && cmd.do === "confirm") {
      // The yes must carry this run's own token, come in time, and say so when the page shows no free cancellation.
      const ok = cmd.token === confirmToken && Date.now() <= S.yesBy && !S.pressed && (S.summary.cancellation.found || cmd.acceptNoFreeCancellation === true);
      if (ok) await pressFinal();
    }
    await sleep(300);
  }
} catch (err) {
  if (err instanceof Stop) { S.status = err.status; S.reason = err.message; }
  else { S.status = S.pressed ? "handed_over" : "failed"; S.reason = (S.pressed ? "Something went wrong after the final button was pressed. Look at the live window. " : "The browser stopped before anything was sent. ") + String((err && err.message) || err).split("\n")[0].slice(0, 200); }
  S.reason = withoutGuest(S.reason, guestValues);
  save();
}

// Handed over: the human may go on in the live window. The script touches nothing more, it only keeps the picture fresh.
if (S.status === "handed_over") {
  const until = S.yesBy || Date.now() + job.yesSeconds * 1000;
  S.yesBy = until;
  save();
  while (Date.now() < until) {
    const cmd = takeCmd();
    if (cmd && cmd.do === "cancel") break;
    await sleep(500);
  }
}
await end();
process.exit(0);
`;
