// Shared pieces of the travel intelligence build. Page text is kept only in a cache folder outside the
// repository (INTEL_CACHE_DIR, default ~/.cache/findland-intel): we never commit other people's text.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Keenable } from "keenable";
import { limitKeenable, keenableGateStats } from "../../src/keenable/limit";

// The build scripts stay well under the organisation limit (10 a second, shared with the live app and the
// other agents, see tasks/kn1.md): 3 a second unless KEENABLE_RPS is set for this run.
process.env.KEENABLE_RPS ??= "3";
limitKeenable();

export const CACHE = process.env.INTEL_CACHE_DIR ?? join(homedir(), ".cache", "findland-intel");
for (const d of ["", "pages", "extract", "embed"]) mkdirSync(join(CACHE, d), { recursive: true });

export const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
export const readJson = <T,>(file: string, fallback: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : fallback);
export const writeJson = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value, null, 1));
export const listJson = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : []);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One site under several country addresses is one source: tripadvisor.co.uk and tripadvisor.ie are tripadvisor.com.
const BRANDS = /^(?:.*\.)?(tripadvisor|trip|getyourguide|viator|lonelyplanet|expedia|klook|civitatis|reddit)\.[a-z.]+$/;
export const hostOf = (url: string) => {
  try {
    const h = new URL(url).hostname.replace(/^(www|m|old|en|us|uk)\./, "").toLowerCase();
    const brand = h.match(BRANDS);
    return brand ? `${brand[1]}.com` : h;
  } catch {
    return "";
  }
};

/** Run fn over items, at most `width` at a time. */
export async function pool<T, R>(items: T[], width: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(width, items.length) }, async () => {
      for (;;) {
        const i = next++;
        if (i >= items.length) return;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

// ---- Keenable -------------------------------------------------------------------------------------------

let k: Keenable | undefined;
export const keenable = () => (k ??= new Keenable({ clientSource: "findland-intel", timeoutMs: 60_000, maxRetries: 1 }));

const callsFile = join(CACHE, "keenable-calls.json");
type Calls = { search: number; fetch: number; fetchedPages: number };
export function countKeenable(kind: "search" | "fetch", pages = 0) {
  const c = readJson<Calls>(callsFile, { search: 0, fetch: 0, fetchedPages: 0 });
  c[kind]++;
  c.fetchedPages += pages;
  writeJson(callsFile, c);
}
export const keenableCalls = () => ({ ...readJson<Calls>(callsFile, { search: 0, fetch: 0, fetchedPages: 0 }), gate: keenableGateStats() });

// ---- OpenAI ---------------------------------------------------------------------------------------------

// One setting for the model. gpt-6-luna is the smallest and cheapest text model on
// https://developers.openai.com/api/docs/models (read 4 December 2026: $0.10 in, $0.50 out per million tokens).
export const INTEL_MODEL = process.env.INTEL_MODEL ?? "gpt-6-luna";
export const EMBED_MODEL = process.env.INTEL_EMBED_MODEL ?? "text-embedding-3-small";
const PRICE_IN = Number(process.env.INTEL_PRICE_IN ?? 0.1);
const PRICE_OUT = Number(process.env.INTEL_PRICE_OUT ?? 0.5);
const PRICE_EMBED = 0.02; // per million tokens, our assumption for the cap only
// Hard caps per UTC day, in code. The run stops when either is reached.
const MAX_CALLS = Number(process.env.INTEL_OPENAI_MAX_CALLS ?? 8000);
const MAX_USD = Number(process.env.INTEL_OPENAI_MAX_USD ?? 5);

type Spend = { calls: number; inTok: number; outTok: number; embedTok: number; usd: number };
const spendFile = () => join(CACHE, `openai-spend-${new Date().toISOString().slice(0, 10)}.json`);
export const spend = () => readJson<Spend>(spendFile(), { calls: 0, inTok: 0, outTok: 0, embedTok: 0, usd: 0 });
function addSpend(inTok: number, outTok: number, embedTok = 0) {
  const s = spend();
  s.calls++;
  s.inTok += inTok;
  s.outTok += outTok;
  s.embedTok += embedTok;
  s.usd = (s.inTok * PRICE_IN + s.outTok * PRICE_OUT + s.embedTok * PRICE_EMBED) / 1e6;
  writeJson(spendFile(), s);
}
export class CapReached extends Error {}
function checkCap() {
  const s = spend();
  if (s.calls >= MAX_CALLS || s.usd >= MAX_USD) throw new CapReached(`OpenAI daily cap reached: ${s.calls} calls, $${s.usd.toFixed(2)}`);
}

type ResponsesReply = {
  output_text?: string;
  output?: { content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number };
};
type EmbeddingsReply = { data: { index: number; embedding: number[] }[]; usage?: { total_tokens?: number } };

async function openai(path: string, body: unknown, timeoutMs: number): Promise<unknown> {
  checkCap();
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  for (let again = 0; ; again++) {
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(`https://api.openai.com/v1/${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      console.log(`[openai] ${path} ${Date.now() - started}ms error ${(e as Error).message}`);
      if (again >= 2) throw e;
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      console.log(`[openai] ${path} ${Date.now() - started}ms error ${res.status}`);
      if (again >= 3) throw new Error(`OpenAI ${res.status}`);
      await sleep(Math.min(20_000, (Number(res.headers.get("retry-after")) || 2 * (again + 1)) * 1000));
      continue;
    }
    const json = await res.json();
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${JSON.stringify(json.error ?? json).slice(0, 300)}`);
    return json;
  }
}

/** One structured answer from the small model. Returns the parsed object, token counts and the time. */
export async function structured<T>(system: string, user: string, name: string, schema: object, model = INTEL_MODEL) {
  const started = Date.now();
  const json = (await openai(
    "responses",
    {
      model,
      input: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      text: { format: { type: "json_schema", name, schema, strict: true } },
      max_output_tokens: 6000,
      store: false,
    },
    90_000,
  )) as ResponsesReply;
  const text: string =
    json.output_text ??
    (json.output ?? [])
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text)
      .join("");
  const inTok = json.usage?.input_tokens ?? 0;
  const outTok = json.usage?.output_tokens ?? 0;
  addSpend(inTok, outTok);
  return { value: JSON.parse(text) as T, inTok, outTok, ms: Date.now() - started };
}

export async function embed(texts: string[], dimensions = 512): Promise<number[][]> {
  const json = (await openai("embeddings", { model: EMBED_MODEL, input: texts, dimensions }, 60_000)) as EmbeddingsReply;
  addSpend(0, 0, json.usage?.total_tokens ?? 0);
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}
