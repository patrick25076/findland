// Which booking system does each operator's own website use, and where does a guest book?
// Reads public pages only: robots.txt, the home page and up to four pages it links to (booking, shop, one
// product, contact). One request every 2 seconds per site. Never posts, never fills a form, never logs in.
// Run:  node --import tsx scripts/engines/scan.ts --max 60        (most visited kinds first, skips what is read)
//       node --import tsx scripts/engines/scan.ts --redo unknown  (read again the ones with nothing found)
// Keeps data/towns/rovaniemi.engines.json, keyed by door id.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { FORM_RE, MAILTO_RE, PRINTS, TEL_RE, type Print } from "./fingerprints";

const args = process.argv.slice(2);
const arg = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const max = Number(arg("--max") ?? 60);
const redo = arg("--redo");
const only = arg("--only");
const slug = arg("--town") ?? "rovaniemi";
const OUT = `data/towns/${slug}.engines.json`;
const UA = "FindlandBot/1.0 (+https://findland.app; reads public pages only, one page every 2 seconds)";
const GAP_MS = 2100;
const TIMEOUT_MS = 12_000;
const AT_ONCE = 16;
const MAX_PAGES = 5;

type TownDoor = { id: string; name: string; kind: string; website?: string; phone?: string; email?: string; bookingMethod?: string };
export type Also = { engine: string; engineName: string; url: string; evidence: string; sourceUrl: string };
export type EngineRow = {
  name: string;
  kind: string;
  website: string;
  // A system's short name, or: form, email, phone, unknown, unreadable.
  engine: string;
  engineName: string;
  // The exact address where a guest books. Missing when none was seen.
  bookUrl?: string;
  ids?: Record<string, string | string[]>;
  // The exact piece of page source the answer rests on.
  evidence?: string;
  sourceUrl: string;
  readAt: string;
  pagesRead: string[];
  // Other systems seen on the same pages, weaker than the first.
  also?: Also[];
  // Said plainly when the answer is thin.
  note?: string;
};
export type Saved = { town: string; readBy: string; updatedAt: string; doors: Record<string, EngineRow> };

const KIND_ORDER = [
  "husky safari", "reindeer farm", "northern lights tour", "snowmobile tour", "attraction", "theme park", "ice fishing", "sauna",
  "restaurant", "tour guide", "tour office", "snowshoe tour", "ice floating", "horse riding", "photography tour", "igloo", "resort",
  "hotel", "cabin", "guesthouse", "hostel", "campsite", "chalet", "apartment", "ski rental", "rental", "bike rental", "cafe", "pub",
  "bar", "taxi", "bus charter",
];

function loadDoors(): TownDoor[] {
  const merged = JSON.parse(readFileSync(`data/towns/${slug}.merged.json`, "utf8"));
  const toursFile = `data/towns/${slug}.tours.json`;
  const tours = existsSync(toursFile) ? JSON.parse(readFileSync(toursFile, "utf8")) : { updates: {}, doors: [] };
  const list: TownDoor[] = [...merged.doors.map((d: TownDoor) => ({ ...d, ...(tours.updates?.[d.id] ?? {}) })), ...tours.doors];
  const seen = new Set<string>();
  return list
    .filter((d) => KIND_ORDER.includes(d.kind) && d.website && !seen.has(d.id) && seen.add(d.id))
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lastHit = new Map<string, number>();

async function get(url: string): Promise<{ ok: boolean; status: number; url: string; body: string; error?: string }> {
  const h = new URL(url).host;
  const wait = (lastHit.get(h) ?? 0) + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(h, Date.now());
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,text/plain;q=0.8", "accept-language": "en,fi;q=0.8" },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    lastHit.set(new URL(res.url).host, Date.now());
    const type = res.headers.get("content-type") ?? "";
    const body = /html|text|xml/.test(type) || !type ? (await res.text()).slice(0, 2_000_000) : "";
    console.log(`[site] GET ${url} ${Date.now() - started}ms ${res.ok ? "ok" : `error ${res.status}`}`);
    return { ok: res.ok, status: res.status, url: res.url, body };
  } catch (e) {
    const error = (e as Error).name === "TimeoutError" ? "timeout" : ((e as { cause?: { code?: string } }).cause?.code ?? (e as Error).message);
    console.log(`[site] GET ${url} ${Date.now() - started}ms error ${error}`);
    return { ok: false, status: 0, url, body: "", error };
  }
}

function robotsRules(text: string): string[] {
  const out: string[] = [];
  let mine = false;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") {
      const hit = m[2].trim() === "*" || /findlandbot/i.test(m[2]);
      mine = lastWasAgent ? mine || hit : hit;
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (key === "disallow" && mine && m[2].trim()) out.push(m[2].trim());
    }
  }
  return out;
}

function allowed(rules: string[], url: string): boolean {
  const u = new URL(url);
  const p = u.pathname + u.search;
  return !rules.some((r) => {
    const re = new RegExp("^" + r.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    return re.test(p);
  });
}

const clean = (html: string) =>
  html
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&#0?38;/g, "&")
    .replace(/&#x2F;/gi, "/");

export const site = (h: string) => h.replace(/^www\./, "").split(".").slice(-2).join(".");

function snippet(html: string, index: number, length: number): string {
  const from = Math.max(0, index - 60);
  return html.slice(from, Math.min(html.length, index + Math.max(length, 20) + 60)).replace(/\s+/g, " ").trim().slice(0, 360);
}

type Hit = { print: Print; url: string; evidence: string; sourceUrl: string; count: number; ids?: Record<string, string | string[]> };

// An address a guest can open and book at.
const BOOK_LINK = /online-sales\/|\/embeds\/book\/|\/items\/\d|johku\.(?:com|fi)\/|\/book|\/shop|checkout|reserv|varaa/i;
const ASSET = /\.(?:js|css|png|jpe?g|svg|gif|webp|woff2?|ico|json)(?:\?|$)/i;

export function printsIn(html: string, pageUrl: string, ownSite: string): Hit[] {
  const hits: Hit[] = [];
  for (const print of PRINTS) {
    const found = [...html.matchAll(print.re)];
    if (!found.length) continue;
    // A link a person can open beats a script or a style file.
    // A vendor's bare home page is never where a guest books.
    const weak = (t: string) => ASSET.test(t) || /^(?:https?:)?\/\/(?:(?:www|api|app|analytics|maps|static|cdn|fonts|uploads)\.)?[a-z0-9-]+\.[a-z]+\/?(?:\?.*)?$/i.test(t) ||/static\.|cdn\.|fonts\.|uploads\.|maps\.|analytics\.|\/\/(?:www\.)?profitroom\.com\/|privacy|tietosuoja|\/terms|\/legal|support\.|\/assets\/|www\.bokun\.io|\/embeds\/(?:api|script)\/|portable-search-bar/.test(t);
    const best =
      found.find((m) => /^(?:https?:)?\/\//.test(m[0]) && BOOK_LINK.test(m[0]) && !weak(m[0])) ??
      found.find((m) => /^https?:/.test(m[0]) && !weak(m[0])) ??
      found[0];
    const text = best[0].replace(/&amp;/g, "&");
    // The operator's own pages are not a marketplace listing of itself.
    if (/^https?:/.test(text) && site(new URL(text).host) === ownSite && print.rank === 3) continue;
    hits.push({
      print,
      url: /^https?:/.test(text) && !weak(text) ? text : /^\/\//.test(text) && !weak(text) ? `https:${text}` : pageUrl,
      evidence: snippet(html, best.index ?? 0, text.length),
      sourceUrl: pageUrl,
      count: found.length,
      ids: print.ids?.(html),
    });
  }
  return hits;
}

const LINK_SCORES: [RegExp, number][] = [
  [/book|varaa|varaus|reserv|buchen|checkout|osta|buy/i, 6],
  [/shop|kauppa|store|ticket|liput|booking/i, 5],
  [/tours?\b|safari|activit|experience|aktivit|elamy|product|tuote|excursion|husky|reindeer|poro|aurora|northern|snowmobile|sauna|rooms?\b|huone|accommodation|majoitus|table|poyta|pöytä|menu|prices|hinnasto/i, 3],
  [/contact|yhteys|ota-yhteytta|yhteydenotto/i, 2],
];

function linksOf(html: string, pageUrl: string, ownSite: string): { url: string; score: number }[] {
  const out = new Map<string, number>();
  for (const m of html.matchAll(/<a\b[^>]*?href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    let u: URL;
    try {
      u = new URL(m[1], pageUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || site(u.host) !== ownSite || ASSET.test(u.pathname) || /\.(pdf|zip|docx?)$/i.test(u.pathname)) continue;
    if (/wp-login|\/login|\/account|\/cart|\/kirjaudu|add-to-cart|\/feed/i.test(u.pathname + u.search)) continue;
    u.hash = "";
    const text = `${u.host.replace(site(u.host), "")} ${u.pathname} ${m[2].replace(/<[^>]+>/g, " ")}`;
    const score = LINK_SCORES.reduce((s, [re, n]) => (re.test(text) ? Math.max(s, n) : s), 0);
    if (!score) continue;
    const key = u.toString();
    out.set(key, Math.max(out.get(key) ?? 0, score + (u.pathname.split("/").filter(Boolean).length > 1 ? 0.5 : 0)));
  }
  return [...out].map(([url, score]) => ({ url, score })).sort((a, b) => b.score - a.score);
}

async function readSite(door: TownDoor): Promise<EngineRow> {
  const readAt = new Date().toISOString();
  const website = door.website!;
  const base: Pick<EngineRow, "name" | "kind" | "website" | "readAt"> = { name: door.name, kind: door.kind, website, readAt };
  let home: URL;
  try {
    home = new URL(website);
  } catch {
    return { ...base, engine: "unreadable", engineName: "not read", sourceUrl: website, pagesRead: [], note: "The website address in our data is not a valid address." };
  }
  const robots = await get(`${home.origin}/robots.txt`);
  const rules = robots.ok && !/<html/i.test(robots.body.slice(0, 500)) ? robotsRules(robots.body) : [];
  if (!allowed(rules, website)) {
    return { ...base, engine: "unreadable", engineName: "not read", sourceUrl: `${home.origin}/robots.txt`, pagesRead: [], note: "The site's robots.txt asks robots not to read it, so we did not." };
  }
  const first = await get(website);
  if (!first.ok || !first.body) {
    return {
      ...base,
      engine: "unreadable",
      engineName: "not read",
      sourceUrl: website,
      pagesRead: [],
      note: `The site did not give us its home page (${first.error ?? `answer ${first.status}`}).`,
    };
  }
  const ownSite = site(new URL(first.url).host);
  const pages: { url: string; html: string }[] = [{ url: first.url, html: clean(first.body) }];
  const hits: Hit[] = printsIn(pages[0].html, first.url, ownSite);
  const tried = new Set([first.url, website, first.url.replace(/\/$/, "")]);
  const strong = () => hits.some((h) => h.print.rank === 1 && (h.ids || h.url !== h.sourceUrl));

  let queue = linksOf(pages[0].html, first.url, ownSite);
  let wentDeeper = false;
  while (pages.length < MAX_PAGES && !strong()) {
    // One booking page, one shop or product page, then the contact page.
    const next = queue.find((l) => !tried.has(l.url) && !tried.has(l.url.replace(/\/$/, "")) && allowed(rules, l.url));
    if (!next) break;
    tried.add(next.url);
    queue = queue.filter((l) => l !== next && (next.score < 3 || Math.floor(l.score) !== Math.floor(next.score) || pages.length >= 3));
    const page = await get(next.url);
    if (!page.ok || !page.body) continue;
    tried.add(page.url);
    const html = clean(page.body);
    pages.push({ url: page.url, html });
    hits.push(...printsIn(html, page.url, site(new URL(page.url).host)));
    // A list of tours: look at one tour too, the widget often sits only there.
    if (!wentDeeper && next.score >= 3 && next.score < 5) {
      wentDeeper = true;
      const deeper = linksOf(html, page.url, ownSite).filter((l) => l.score >= 3 && l.url.length > next.url.length && !tried.has(l.url));
      queue = [...deeper.slice(0, 1), ...queue];
    }
  }

  const pagesRead = pages.map((p) => p.url);
  const byEngine = new Map<string, Hit>();
  for (const h of hits) {
    const have = byEngine.get(h.print.engine);
    if (!have) byEngine.set(h.print.engine, h);
    else {
      have.count += h.count;
      if (!have.ids && h.ids) Object.assign(have, { ids: h.ids, url: h.url, evidence: h.evidence, sourceUrl: h.sourceUrl });
      else if (have.url === have.sourceUrl && h.url !== h.sourceUrl) Object.assign(have, { url: h.url, evidence: h.evidence, sourceUrl: h.sourceUrl });
    }
  }
  const ranked = [...byEngine.values()].sort((a, b) => a.print.rank - b.print.rank || b.count - a.count);
  const also = ranked.slice(1).map((h) => ({ engine: h.print.engine, engineName: h.print.name, url: h.url, evidence: h.evidence, sourceUrl: h.sourceUrl }));
  if (ranked.length) {
    const top = ranked[0];
    return {
      ...base,
      engine: top.print.engine,
      engineName: top.print.name,
      bookUrl: top.url,
      ids: top.ids,
      evidence: top.evidence,
      sourceUrl: top.sourceUrl,
      pagesRead,
      also: also.length ? also : undefined,
      note: top.print.rank === 3 ? `Only a link to ${top.print.name} was seen. No booking system of its own on ${pagesRead.length} pages read.` : undefined,
    };
  }

  // Nothing sold online that we could see: a form, then an email address, then a phone number.
  const find = (re: RegExp, prefer?: RegExp) => {
    const order = prefer ? [...pages].sort((a, b) => Number(prefer.test(b.url)) - Number(prefer.test(a.url))) : pages;
    for (const p of order) {
      re.lastIndex = 0;
      const m = re.exec(p.html);
      if (m) return { m, page: p };
    }
    return null;
  };
  const thin = `No booking system seen on ${pagesRead.length} page${pagesRead.length === 1 ? "" : "s"} read.`;
  const form = find(FORM_RE, /book|varaa|varaus|reserv|contact|yhteys/i);
  if (form) {
    return { ...base, engine: "form", engineName: "enquiry form", bookUrl: form.page.url, evidence: snippet(form.page.html, form.m.index, form.m[0].length), sourceUrl: form.page.url, pagesRead, note: `${thin} The site has a form to fill in.` };
  }
  const mail = find(MAILTO_RE);
  if (mail) {
    return { ...base, engine: "email", engineName: "email only", bookUrl: `mailto:${mail.m[1]}`, evidence: snippet(mail.page.html, mail.m.index, mail.m[0].length), sourceUrl: mail.page.url, pagesRead, note: `${thin} The site gives an email address.` };
  }
  const tel = find(TEL_RE);
  if (tel) {
    return { ...base, engine: "phone", engineName: "phone only", bookUrl: `tel:${tel.m[1].replace(/[^+0-9]/g, "")}`, evidence: snippet(tel.page.html, tel.m.index, tel.m[0].length), sourceUrl: tel.page.url, pagesRead, note: `${thin} The site gives a phone number.` };
  }
  return { ...base, engine: "unknown", engineName: "not found", sourceUrl: first.url, pagesRead, note: `${thin} The page may build itself in the browser, which this reader does not run.` };
}

const EAT = new Set(["restaurant", "cafe", "pub", "bar"]);
const STAY_SYSTEMS = new Set(["profitroom", "mews", "cloudbeds", "sirvoy", "beds24", "lodgify", "smoobu", "bookvisit", "moder", "hotellinx", "nettihotelli", "hotelrunner", "booking-com", "airbnb"]);
const SYSTEM_ROWS = (r: EngineRow) => !["form", "email", "phone", "unknown", "unreadable"].includes(r.engine);

// Says plainly where a row is thinner than it looks.
function tidy(r: EngineRow): EngineRow {
  const notes: string[] = r.note ? [r.note] : [];
  if (r.engine === "wix-bookings" && r.bookUrl === r.sourceUrl) {
    const route = /"\.\/book-online"/.test(r.evidence ?? "");
    if (route) r.bookUrl = new URL("/book-online", r.sourceUrl).toString();
    else notes.push("The site has Wix Bookings installed. We did not see the page where a guest uses it, so the link is the page we read.");
  } else if (SYSTEM_ROWS(r) && r.bookUrl === r.sourceUrl && !r.ids && !/^own /.test(r.engineName)) {
    notes.push(`The ${r.engineName} script is on this page. We did not see a direct booking address, so the link is the page itself.`);
  }
  if (EAT.has(r.kind) && STAY_SYSTEMS.has(r.engine)) {
    notes.push(`${r.engineName} is the room booking system of the site this place belongs to. No table booking of its own was seen.`);
  }
  return { ...r, note: notes.length ? [...new Set(notes)].join(" ") : undefined };
}

async function main() {
  const saved: Saved = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { town: "Rovaniemi", readBy: UA, updatedAt: "", doors: {} };
  const doors = loadDoors();
  const todo = doors
    .filter((d) => (only ? d.id === only || d.website!.includes(only) : redo ? redo.split(",").includes(saved.doors[d.id]?.engine ?? "") : !saved.doors[d.id]))
    .slice(0, max);
  console.log(`${doors.length} operators with a website, ${Object.keys(saved.doors).length} read before, ${todo.length} to read now`);

  // One site is read once, also when two doors share it.
  const bySite = new Map<string, TownDoor[]>();
  for (const d of todo) {
    let key = d.website!;
    try {
      const u = new URL(d.website!);
      key = u.host.replace(/^www\./, "") + u.pathname.replace(/\/$/, "");
    } catch {}
    bySite.set(key, [...(bySite.get(key) ?? []), d]);
  }
  const groups = [...bySite.values()];
  let done = 0;
  const save = () => {
    saved.updatedAt = new Date().toISOString();
    saved.readBy = UA;
    writeFileSync(OUT, JSON.stringify(saved, null, 1) + "\n");
  };
  const worker = async () => {
    for (let g = groups.shift(); g; g = groups.shift()) {
      const row = await readSite(g[0]).catch((e) => {
        console.log(`[scan] ${g![0].id} error ${(e as Error).message}`);
        return null;
      });
      if (row) for (const d of g) saved.doors[d.id] = tidy({ ...row, name: d.name, kind: d.kind });
      done += 1;
      if (row) console.log(`[scan] ${done}/${bySite.size} ${g[0].name}: ${row.engineName}${row.bookUrl ? ` ${row.bookUrl}` : ""}`);
      if (done % 10 === 0) save();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  save();

  const count = new Map<string, number>();
  for (const r of Object.values(saved.doors)) count.set(r.engineName, (count.get(r.engineName) ?? 0) + 1);
  console.log(`\n${Object.keys(saved.doors).length} operators in ${OUT}`);
  for (const [name, n] of [...count].sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(4)}  ${name}`);
}

if (process.argv[1]?.endsWith("scan.ts")) main();
