// Step 3: check every tip against the rules, drop duplicates, join the same tip from several pages into one
// with a count of sources, apply the two source rule for serious claims about a business, and write
// data/towns/rovaniemi.intel.json plus the numbers in data/intel/report.json.
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/intel/build.mts [--join 0.86]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE, EMBED_MODEL, INTEL_MODEL, embed, hash, hostOf, keenableCalls, listJson, readJson, spend, writeJson } from "./lib.mjs";
import type { Extracted } from "./extract.mjs";
import { TOPICS } from "./queries.mjs";

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
const JOIN = arg("join", 0.86); // cosine at or above this: the same tip
const JOIN_HARM = 0.75; // a little looser than a join, only to ask "do two separate sites make the same serious claim about this business"

type Page = { url: string; title: string; publishedAt?: string; acquiredAt?: string; readAt: string; lang: string; ok: boolean; content: string };
type Source = { url: string; site: string; title: string; kind: string; lang: string; date?: string; dateIs?: "experience" | "page"; readAt: string; quote?: string };
type Raw = {
  text: string;
  topic: string;
  operator: string;
  opKey: string;
  doorId?: string;
  sentiment: "praise" | "warning" | "neutral";
  harm: string;
  keywords: string[];
  source: Source;
};

const dropped: Record<string, number> = {};
const drop = (why: string, n = 1) => (dropped[why] = (dropped[why] ?? 0) + n);

// ---- businesses we know, to tie a named operator to its profile -----------------------------------------
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(oy|ltd|ab|ky|tmi|the|rovaniemi)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
type Door = { id: string; name: string; website?: string };
const doors = new Map<string, Door>();
for (const f of ["rovaniemi.tours.json", "rovaniemi.merged.json"])
  for (const d of JSON.parse(readFileSync(`data/towns/${f}`, "utf8")).doors as Door[]) if (!doors.has(d.id)) doors.set(d.id, d);
const byName = new Map<string, Door>();
for (const fromMap of [false, true])
  for (const d of doors.values()) {
    const n = fold(d.name);
    if (d.id.startsWith("door-osm") === fromMap && n.length >= 5 && !byName.has(n)) byName.set(n, d);
  }
for (const o of JSON.parse(readFileSync("data/towns/rovaniemi.prices.json", "utf8")).offers as { business: string; doorId?: string }[]) {
  const d = o.doorId ? doors.get(o.doorId) : undefined;
  if (d) byName.set(fold(o.business.replace(/\(.*?\)/g, "")), d);
}
const names = [...byName.keys()].sort((a, b) => b.length - a.length);
function doorFor(operator: string): Door | undefined {
  const n = fold(operator);
  if (n.length < 5) return undefined;
  const exact = byName.get(n);
  if (exact) return exact;
  // "Bearhill Husky Tours" names "bearhill husky": whole words, and the shorter name has two words or 9 letters.
  for (const cand of names) {
    const [short, long] = cand.length <= n.length ? [cand, n] : [n, cand];
    if ((short.includes(" ") || short.length >= 9) && ` ${long} `.includes(` ${short} `)) return byName.get(cand);
  }
  return undefined;
}

// ---- checks on one tip ----------------------------------------------------------------------------------
const wordsOf = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ");
function gramSet(text: string, n: number) {
  const w = wordsOf(text);
  const set = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) set.add(w.slice(i, i + n).join(" "));
  return set;
}
const COPY_RUN = 9; // nine words in a row that are also on the page: not our own words
const PERSONAL = /\bu\/\w|(^|\s)@\w{3,}|\b(reviewer|user|blogger|author|guide|host|driver|owner) (named|called) |\b(Mr|Mrs|Ms|Dr)\.? [A-Z]/;
const SERIOUS = /\b(unsafe|dangerous|injur\w*|accident|crash\w*|broken (rib|bone|arm|leg)\w*|hospital|scam\w*|fraud\w*|cheat\w*|stole\w*|theft|dishonest|lied|lying|rip-?off|abus\w*|cruel\w*|mistreat\w*|neglect\w*|starv\w*|malnourish\w*|beaten|beat the|illegal\w*|expired|food poisoning|harass\w*|racis\w*|assault\w*|drunk)\b/i;
const NOT_A_TRAVELLER = /\b(former|ex|current)[- ](worker|employee|guide|staff)|\b(worker|employee|staff member|insider|competitor)s? (alleged|claimed|said|says|reported)|who (said they )?worked (for|at)|rumou?r|heard that\b/i;
const cleanDate = (s: string | undefined): string | undefined => {
  const m = (s ?? "").match(/^(\d{4})(-\d{2})?(-\d{2})?/);
  if (!m) return undefined;
  const y = Number(m[1]);
  if (y < 2008 || `${m[0]}` > new Date().toISOString().slice(0, 10)) return undefined;
  return m[0];
};

const raw: Raw[] = [];
const pageStats = { extracted: 0, notRelevant: 0, businessOwnPage: 0, noTips: 0, used: 0 };
const kinds: Record<string, number> = {};
const langs: Record<string, number> = {};
for (const f of listJson(join(CACHE, "extract"))) {
  const ex = JSON.parse(readFileSync(join(CACHE, "extract", f), "utf8")) as Extracted & { url: string };
  const page = readJson<Page | null>(join(CACHE, "pages", f), null);
  if (!page) continue;
  pageStats.extracted++;
  if (!ex.relevant) {
    pageStats.notRelevant++;
    drop("page is not about visiting the Rovaniemi area", ex.tips.length);
    continue;
  }
  if (ex.kind === "business") {
    pageStats.businessOwnPage++;
    drop("a business describing its own product", ex.tips.length);
    continue;
  }
  if (ex.tips.length === 0) {
    pageStats.noTips++;
    continue;
  }
  const grams = gramSet(page.content, COPY_RUN);
  const flat = ` ${wordsOf(page.content).join(" ")} `;
  const pageDate = cleanDate(page.publishedAt) ?? cleanDate(ex.published);
  let quoteUsed = false;
  let kept = 0;
  const seen: string[][] = [];
  for (const t of ex.tips) {
    const text = t.text.replace(/\s+/g, " ").trim();
    if (text.length < 30 || text.length > 280) {
      drop("too short or too long");
      continue;
    }
    if (PERSONAL.test(text)) {
      drop("names or describes a person");
      continue;
    }
    if ([...gramSet(text, COPY_RUN)].some((g) => grams.has(g))) {
      drop("copied from the page, not our own words");
      continue;
    }
    const w = wordsOf(text);
    if (seen.some((o) => o.filter((x) => w.includes(x)).length / Math.max(o.length, w.length) > 0.8)) {
      drop("said twice on the same page");
      continue;
    }
    seen.push(w);
    let quote: string | undefined;
    const q = t.quote.replace(/\s+/g, " ").trim();
    if (q && !quoteUsed && wordsOf(q).length >= 4 && wordsOf(q).length < 20 && flat.includes(` ${wordsOf(q).join(" ")} `) && !PERSONAL.test(q)) {
      quote = q;
      quoteUsed = true;
    }
    const when = cleanDate(t.when);
    const door = t.operator ? doorFor(t.operator) : undefined;
    raw.push({
      text,
      topic: (TOPICS as readonly string[]).includes(t.topic) ? t.topic : "practical",
      operator: t.operator.trim(),
      opKey: door?.id ?? fold(t.operator),
      doorId: door?.id,
      sentiment: t.sentiment as Raw["sentiment"],
      // The model marks serious claims. Words like these mark one too, in case the model missed it.
      harm: !t.operator.trim() ? "none" : t.harm !== "none" ? t.harm : t.sentiment === "warning" && (SERIOUS.test(text) || NOT_A_TRAVELLER.test(text)) ? "other_serious" : "none",
      keywords: t.keywords.map((k) => k.toLowerCase().trim()).filter((k) => k.length > 1 && k.length < 30).slice(0, 6),
      source: {
        url: page.url,
        site: hostOf(page.url),
        title: page.title.slice(0, 100),
        kind: ex.kind,
        lang: (ex.language || page.lang || "en").slice(0, 2).toLowerCase(),
        date: when ?? pageDate,
        dateIs: when ? "experience" : pageDate ? "page" : undefined,
        readAt: page.readAt,
        quote,
      },
    });
    kept++;
  }
  if (kept) {
    pageStats.used++;
    kinds[ex.kind] = (kinds[ex.kind] ?? 0) + 1;
    const l = (ex.language || "en").slice(0, 2).toLowerCase();
    langs[l] = (langs[l] ?? 0) + 1;
  }
}
console.log(`tips that passed the checks: ${raw.length} from ${pageStats.used} pages`);

// The name travellers use most for each business is the one we show.
const nameVotes = new Map<string, Map<string, number>>();
for (const r of raw) {
  if (!r.operator) continue;
  const m = nameVotes.get(r.opKey) ?? new Map<string, number>();
  m.set(r.operator, (m.get(r.operator) ?? 0) + 1);
  nameVotes.set(r.opKey, m);
}
for (const r of raw) if (r.operator) r.operator = [...nameVotes.get(r.opKey)!.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];

// ---- embeddings, kept in the cache by text ---------------------------------------------------------------
const embFile = join(CACHE, "embed", `${EMBED_MODEL}-512.json`);
const embCache = readJson<Record<string, number[]>>(embFile, {});
const need = [...new Set(raw.map((r) => r.text))].filter((t) => !embCache[hash(t)]);
for (let i = 0; i < need.length; i += 256) {
  const part = need.slice(i, i + 256);
  const vecs = await embed(part);
  part.forEach((t, j) => (embCache[hash(t)] = vecs[j].map((x) => Math.round(x * 1e4) / 1e4)));
  console.log(`  embedded ${Math.min(i + 256, need.length)} of ${need.length}`);
}
if (need.length) writeJson(embFile, embCache);
const vec = raw.map((r) => Float32Array.from(embCache[hash(r.text)]));
const cos = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s; // OpenAI vectors are unit length; rounding changes that by less than 0.001
};

// ---- join the same tip from several pages ----------------------------------------------------------------
// A tip with numbers and a newer date leads its group. A tip joins the first leader that says the same thing
// about the same business with the same feeling.
const order = raw
  .map((_, i) => i)
  .sort((a, b) => Number(/\d/.test(raw[b].text)) - Number(/\d/.test(raw[a].text)) || (raw[b].source.date ?? "").localeCompare(raw[a].source.date ?? ""));
type Group = { lead: number; members: number[] };
const groups: Group[] = [];
const groupsOf = new Map<string, Group[]>();
for (const i of order) {
  const r = raw[i];
  let best: Group | undefined;
  let bestCos = JOIN;
  const bucket = groupsOf.get(`${r.opKey}|${r.sentiment}`) ?? [];
  groupsOf.set(`${r.opKey}|${r.sentiment}`, bucket);
  for (const g of bucket) {
    const c = cos(vec[g.lead], vec[i]);
    if (c >= bestCos) {
      best = g;
      bestCos = c;
    }
  }
  if (best) best.members.push(i);
  else {
    const g = { lead: i, members: [i] };
    groups.push(g);
    bucket.push(g);
  }
}

if (process.argv.includes("--debug")) {
  for (const g of groups.filter((g) => g.members.length > 1).slice(0, 14)) console.log("JOINED\n  " + g.members.map((i) => `${cos(vec[g.lead], vec[i]).toFixed(2)} ${raw[i].text}`).join("\n  "));
  let shown = 0;
  for (let a = 0; a < groups.length && shown < 14; a += 7)
    for (let b = a + 1; b < groups.length; b++) {
      const c = cos(vec[groups[a].lead], vec[groups[b].lead]);
      if (c >= JOIN - 0.08 && c < JOIN) {
        console.log(`NEAR MISS ${c.toFixed(2)} [${raw[groups[a].lead].opKey}|${raw[groups[b].lead].opKey}]\n  ${raw[groups[a].lead].text}\n  ${raw[groups[b].lead].text}`);
        shown++;
        break;
      }
    }
}

// ---- the two source rule for serious claims about a named business ---------------------------------------
const sitesOf = (idx: number[]) => new Set(idx.map((i) => raw[i].source.site));
let seriousKept = 0;
const seriousOf = new Map<string, number[]>();
raw.forEach((r, i) => {
  if (r.harm !== "none") seriousOf.set(r.opKey, [...(seriousOf.get(r.opKey) ?? []), i]);
});
const keptGroups: (Group & { someReport?: boolean })[] = [];
for (const g of groups) {
  const lead = raw[g.lead];
  const serious = g.members.some((i) => raw[i].harm !== "none");
  if (!serious) {
    keptGroups.push(g);
    continue;
  }
  // Other pages that make a like claim about the same business, on another site.
  const harm = raw[g.members.find((i) => raw[i].harm !== "none")!].harm;
  // Not a traveller's own experience (a worker, a competitor, hearsay): never shown, however many pages repeat it.
  if (g.members.some((i) => NOT_A_TRAVELLER.test(raw[i].text))) {
    drop("serious claim about a named business that is not a traveller's own experience", g.members.length);
    continue;
  }
  // The same kind of harm, said in nearly the same way, about the same business, on another site.
  const like = (seriousOf.get(lead.opKey) ?? []).filter((i) => raw[i].harm === harm && !NOT_A_TRAVELLER.test(raw[i].text) && cos(vec[g.lead], vec[i]) >= JOIN_HARM);
  if (sitesOf([...g.members, ...like]).size >= 2) {
    const members = [...new Set([...g.members, ...like])];
    if (keptGroups.some((k) => k.someReport && k.members.some((m) => members.includes(m)))) continue; // already shown once
    keptGroups.push({ lead: g.lead, members, someReport: true });
    seriousKept++;
  } else {
    drop("serious claim about a named business with only one independent source", g.members.length);
  }
}

// ---- write -----------------------------------------------------------------------------------------------
const newestOf = (s: Source[]) => s.map((x) => x.date).filter(Boolean).sort().pop();
const oldestOf = (s: Source[]) => s.map((x) => x.date).filter(Boolean).sort()[0];
const tips = keptGroups.map((g) => {
  const lead = raw[g.lead];
  const byUrl = new Map<string, Source>();
  for (const i of g.members) if (!byUrl.has(raw[i].source.url)) byUrl.set(raw[i].source.url, raw[i].source);
  const sources = [...byUrl.values()].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const text = g.someReport ? `Some travellers report: ${lead.text}` : lead.text;
  return {
    id: `t${hash(lead.text).slice(0, 9)}`,
    text,
    topic: lead.topic,
    sentiment: lead.sentiment,
    business: lead.operator || undefined,
    doorId: lead.doorId,
    someTravellersReport: g.someReport || undefined,
    // How many separate sites say this (two pages of one site count once), and on how many pages.
    sourceCount: new Set(sources.map((s) => s.site)).size,
    pageCount: sources.length,
    newest: newestOf(sources),
    oldest: oldestOf(sources),
    keywords: [...new Set(g.members.flatMap((i) => raw[i].keywords))].slice(0, 10),
    sources: sources.slice(0, 8),
    lead: g.lead,
  };
});
drop("same tip already kept from another page (joined, counted as a source)", raw.length - groups.length);

// Nearest tips by meaning, worked out now so the lookup needs no model: a keyword hit can pull in its neighbours.
const near = tips.map((t, a) => {
  const scored: [number, number][] = [];
  for (let b = 0; b < tips.length; b++) {
    if (a === b) continue;
    const c = cos(vec[t.lead], vec[tips[b].lead]);
    if (c >= 0.55) scored.push([c, b]);
  }
  return scored.sort((x, y) => y[0] - x[0]).slice(0, 4).map(([, b]) => tips[b].id);
});
const outTips = tips.map(({ lead: _lead, ...t }, i) => ({ ...t, near: near[i] }));

const biz = new Map<string, { doorId?: string; name: string; urls: Set<string>; sites: Set<string>; dates: string[]; praise: string[]; warnings: string[]; tips: string[] }>();
for (const t of outTips) {
  if (!t.business) continue;
  const key = t.doorId ?? fold(t.business);
  const b = biz.get(key) ?? { doorId: t.doorId, name: t.business, urls: new Set(), sites: new Set(), dates: [], praise: [], warnings: [], tips: [] };
  biz.set(key, b);
  for (const s of t.sources) {
    b.urls.add(s.url);
    b.sites.add(s.site);
    if (s.date) b.dates.push(s.date);
  }
  (t.sentiment === "praise" ? b.praise : t.sentiment === "warning" ? b.warnings : b.tips).push(t.id);
}
const businesses = [...biz.values()]
  .map((b) => ({ doorId: b.doorId, name: b.name, sourceCount: b.sites.size, pageCount: b.urls.size, newest: b.dates.sort().pop(), praise: b.praise, warnings: b.warnings, tips: b.tips }))
  .sort((a, b) => b.sourceCount - a.sourceCount);

const builtAt = new Date().toISOString();
const how = "Public pages found and read through Keenable. Each tip is written in our own words by a small model and checked in code. Sources are linked. Page text is not stored.";
writeFileSync(
  "data/towns/rovaniemi.intel.json",
  `{"town":"Rovaniemi","builtAt":${JSON.stringify(builtAt)},"how":${JSON.stringify(how)},\n"tips":[\n${outTips.map((t) => JSON.stringify(t)).join(",\n")}\n],\n"businesses":[\n${businesses.map((b) => JSON.stringify(b)).join(",\n")}\n]}\n`,
);

const found = Object.keys(readJson<Record<string, unknown>>(join(CACHE, "found.json"), {})).length;
const pages = listJson(join(CACHE, "pages")).map((f) => readJson<Page>(join(CACHE, "pages", f), {} as Page));
const report = {
  builtAt,
  model: INTEL_MODEL,
  embeddingModel: EMBED_MODEL,
  pagesFound: found,
  pagesRead: pages.filter((p) => p.ok).length,
  pagesNotReadable: pages.filter((p) => !p.ok).length,
  pages: pageStats,
  pagesByKind: kinds,
  pagesByLanguage: langs,
  sites: new Set(outTips.flatMap((t) => t.sources.map((s) => s.site))).size,
  tipsFromModel: raw.length + Object.entries(dropped).filter(([k]) => !k.startsWith("same tip")).reduce((n, [, v]) => n + v, 0),
  tipsKept: outTips.length,
  tipsWithTwoOrMoreSources: outTips.filter((t) => t.sourceCount > 1).length,
  tipsAboutABusiness: outTips.filter((t) => t.business).length,
  businessesWithTips: businesses.length,
  businessesTiedToAProfile: businesses.filter((b) => b.doorId).length,
  seriousClaimsKeptWithTwoSources: seriousKept,
  dropped,
  byTopic: Object.fromEntries(TOPICS.map((t) => [t, outTips.filter((x) => x.topic === t).length])),
  undated: outTips.filter((t) => !t.newest).length,
  keenable: keenableCalls(),
  openaiToday: spend(),
};
writeJson("data/intel/report.json", report);
console.log(JSON.stringify(report, null, 1));
