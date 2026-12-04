// Step 1: find public pages about visiting Rovaniemi through Keenable search, then read them through
// Keenable fetch (20 pages a request). Page text goes to the cache folder outside the repository.
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/intel/collect.mts [--operators 150] [--max-pages 400] [--search-only]
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CACHE, countKeenable, hash, hostOf, keenable, keenableCalls, pool, readJson, writeJson } from "./lib.mjs";
import { businessHosts, moreQueries, operatorQueries, topicQueries } from "./queries.mjs";

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
const OPERATORS = arg("operators", 0);
const MAX_PAGES = arg("max-pages", 400);
const SEARCH_ONLY = process.argv.includes("--search-only");

export type Found = {
  url: string;
  title: string;
  publishedAt?: string;
  acquiredAt?: string;
  lang: string;
  topics: string[];
  operators: string[];
  hits: number;
};

// Never read: sites behind a login or a paywall, social video, shops, and booking marketplaces' search pages.
const SKIP_HOST = /(^|\.)(instagram|facebook|tiktok|youtube|youtu|pinterest|twitter|x|linkedin|amazon|ebay|booking|airbnb|expedia|hotels|agoda|skyscanner|kayak|google|bing|quora|medium|nytimes|ft|wsj|telegraph|thetimes)\.[a-z.]+$/;
const ABOUT = /rovaniemi|lapland|lappi|laponie|laponia|lappland|lapponia|napapiiri|santa claus|joulupuk|père noël|papa noel|babbo natale|weihnachtsmann|arctic circle/i;

const foundFile = join(CACHE, "found.json");
const doneFile = join(CACHE, "queries-done.json");
const found = readJson<Record<string, Found>>(foundFile, {});
const done = new Set(readJson<string[]>(doneFile, []));
const ownSites = businessHosts();

const queries = [...topicQueries(), ...moreQueries(), ...operatorQueries(OPERATORS)].filter((q) => !done.has(`${q.site ?? ""}|${q.query}`));
console.log(`searches to run: ${queries.length} (already done: ${done.size})`);

const cleanUrl = (raw: string) => {
  const u = new URL(raw);
  u.hash = "";
  for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref|share)/.test(p)) u.searchParams.delete(p);
  return u.toString().replace(/\/+$/, "");
};

await pool(queries, 3, async (q) => {
  try {
    const res = await keenable().search(q.query, { mode: "realtime", maxResults: 20, site: q.site, snippetMaxLength: 200, disableCards: true });
    countKeenable("search");
    for (const r of res.results) {
      const host = hostOf(r.url);
      if (!host || SKIP_HOST.test(host) || ownSites.has(host)) continue;
      if (!ABOUT.test(`${r.title} ${r.snippet} ${r.url}`)) continue;
      const url = cleanUrl(r.url);
      const f = (found[url] ??= { url, title: r.title.slice(0, 140), publishedAt: r.publishedAt, acquiredAt: r.acquiredAt, lang: q.lang, topics: [], operators: [], hits: 0 });
      f.hits++;
      if (q.topic && !f.topics.includes(q.topic)) f.topics.push(q.topic);
      if (q.operator && !f.operators.includes(q.operator)) f.operators.push(q.operator);
    }
    done.add(`${q.site ?? ""}|${q.query}`);
  } catch (e) {
    console.log(`search failed "${q.query}": ${(e as Error).message}`);
  }
});
writeJson(foundFile, found);
writeJson(doneFile, [...done]);
console.log(`pages found so far: ${Object.keys(found).length}`);
if (SEARCH_ONLY) process.exit(0);

// Read the pages not read yet: the ones several searches agree on first, at most 60 from one site per run.
const pageFile = (url: string) => join(CACHE, "pages", `${hash(url)}.json`);
const perHost = new Map<string, number>();
const todo = Object.values(found)
  .filter((f) => !existsSync(pageFile(f.url)))
  .sort((a, b) => b.hits - a.hits)
  .filter((f) => {
    const h = hostOf(f.url);
    perHost.set(h, (perHost.get(h) ?? 0) + 1);
    return perHost.get(h)! <= 60;
  })
  .slice(0, MAX_PAGES);
console.log(`pages to read now: ${todo.length}`);

const batches: Found[][] = [];
for (let i = 0; i < todo.length; i += 20) batches.push(todo.slice(i, i + 20));
let read = 0;
let failed = 0;
await pool(batches, 3, async (batch) => {
  try {
    const res = await keenable().fetch(batch.map((b) => b.url), { maxChars: 16_000 });
    countKeenable("fetch", batch.length);
    res.results.forEach((p, i) => {
      // Keenable returns the pages in the order asked. A page it could not read is kept as failed, so it is not asked again.
      const f = batch.find((b) => b.url === p.url || b.url.replace(/\/$/, "") === p.url.replace(/\/$/, "")) ?? batch[i];
      const ok = !p.error && typeof p.content === "string" && p.content.length > 400;
      ok ? read++ : failed++;
      writeJson(pageFile(f.url), {
        ...f,
        readAt: new Date().toISOString(),
        publishedAt: f.publishedAt ?? p.publishedAt,
        ok,
        error: p.error ? String((p.error as { message?: string }).message ?? p.error).slice(0, 200) : undefined,
        content: ok ? p.content : "",
      });
    });
  } catch (e) {
    failed += batch.length;
    console.log(`fetch failed for ${batch.length} pages: ${(e as Error).message}`);
  }
});
console.log(`read ${read}, could not read ${failed}`);
console.log("Keenable calls so far:", JSON.stringify(keenableCalls()));
