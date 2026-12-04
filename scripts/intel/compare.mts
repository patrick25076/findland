// The same 50 pages through both extractors: OpenAI's small model (one call a page, our prompt) and
// Keenable fetch with a schema (20 pages a call, the model Keenable runs). Same schema, same checks.
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/intel/compare.mts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE, INTEL_MODEL, countKeenable, keenable, listJson, readJson, writeJson } from "./lib.mjs";
import { SCHEMA, type Extracted } from "./extract.mjs";
import { TOPICS } from "./queries.mjs";

type Page = { url: string; ok: boolean; content: string };
const files = listJson(join(CACHE, "extract")).sort().slice(0, 50);
const pages = files.map((f) => ({ f, page: readJson<Page>(join(CACHE, "pages", f), {} as Page), ours: JSON.parse(readFileSync(join(CACHE, "extract", f), "utf8")) as Extracted & { ms: number; inTok: number; outTok: number } }));

const wordsOf = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ");
const grams = (text: string, n = 9) => {
  const w = wordsOf(text);
  const set = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) set.add(w.slice(i, i + n).join(" "));
  return set;
};
const PERSONAL = /\bu\/\w|(^|\s)@\w{3,}|\b(reviewer|user|blogger|author|guide|host|driver|owner) (named|called) |\b(Mr|Mrs|Ms|Dr)\.? [A-Z]/;

function judge(label: string, results: { page: Page; ex: Extracted | null }[], seconds: number, usd: number | null) {
  let pagesOk = 0, tips = 0, copied = 0, personal = 0, tooLong = 0, badTopic = 0, withNumber = 0, withOperator = 0, relevantFalse = 0;
  for (const { page, ex } of results) {
    if (!ex || !Array.isArray(ex.tips)) continue;
    pagesOk++;
    if (ex.relevant === false) relevantFalse++;
    const g = grams(page.content);
    for (const t of ex.tips) {
      if (!t || typeof t.text !== "string") continue;
      tips++;
      if ([...grams(t.text)].some((x) => g.has(x))) copied++;
      if (PERSONAL.test(t.text)) personal++;
      if (t.text.length > 280) tooLong++;
      if (!(TOPICS as readonly string[]).includes(t.topic)) badTopic++;
      if (/\d/.test(t.text)) withNumber++;
      if (t.operator) withOperator++;
    }
  }
  const pct = (n: number) => `${tips ? Math.round((n / tips) * 100) : 0} %`;
  return {
    extractor: label,
    pagesAsked: results.length,
    pagesAnswered: pagesOk,
    saidNotRelevant: relevantFalse,
    tips,
    tipsPerPage: pagesOk ? Math.round((tips / pagesOk) * 10) / 10 : 0,
    copiedNineWordsInARow: `${copied} (${pct(copied)})`,
    namesAPerson: personal,
    longerThan280: tooLong,
    topicOutsideTheList: badTopic,
    withANumber: pct(withNumber),
    aboutANamedBusiness: pct(withOperator),
    wallSeconds: Math.round(seconds),
    usd,
  };
}

// OpenAI: already run by extract.mts, the time and tokens of each call are on the record.
const ourSeconds = pages.reduce((n, p) => n + p.ours.ms, 0) / 1000;
const ourUsd = pages.reduce((n, p) => n + (p.ours.inTok * 0.1 + p.ours.outTok * 0.5) / 1e6, 0);
const a = judge(`OpenAI ${INTEL_MODEL}, 1 page a call`, pages.map((p) => ({ page: p.page, ex: p.ours })), ourSeconds / 8, Math.round(ourUsd * 1000) / 1000);
(a as Record<string, unknown>).note = `sum of call times ${Math.round(ourSeconds)} s, run 8 at a time`;

// Keenable: the same schema on the fetch call. Keenable accepts no system prompt next to a schema, so the rules live in the field descriptions.
const kSchema = JSON.parse(JSON.stringify(SCHEMA));
kSchema.properties.tips.description =
  "Up to 12 concrete tips for a visitor to Rovaniemi, each rewritten in your own plain English words, never copied. No names of private persons, no usernames. Keep prices, times and business names as the page gives them.";
const started = Date.now();
const got = new Map<string, Extracted | null>();
let usage = 0;
for (let i = 0; i < pages.length; i += 20) {
  const batch = pages.slice(i, i + 20);
  try {
    const res = await keenable().fetch(batch.map((b) => b.page.url), { schema: kSchema, maxChars: 14_000 });
    countKeenable("fetch", batch.length);
    res.results.forEach((r, j) => {
      got.set(batch[j].f, (r.structured as Extracted | undefined) ?? null);
      usage += Number((r.usage as { credits?: number } | undefined)?.credits ?? 0);
    });
  } catch (e) {
    console.log(`Keenable fetch failed: ${(e as Error).message.slice(0, 300)}`);
  }
}
const b = judge("Keenable fetch with schema, 20 pages a call", pages.map((p) => ({ page: p.page, ex: got.get(p.f) ?? null })), (Date.now() - started) / 1000, null);
(b as Record<string, unknown>).note = `Keenable credits reported on the answers: ${usage}`;

const out = { ranAt: new Date().toISOString(), pages: pages.length, results: [a, b] };
writeJson("data/intel/compare.json", out);
writeJson(join(CACHE, "compare-keenable-raw.json"), Object.fromEntries(got));
console.log(JSON.stringify(out, null, 1));
