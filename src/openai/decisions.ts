// OpenAI Decisions API: typed answers (yes or no with a probability, one choice from a fixed list) about a text.
// Docs: https://developers.openai.com/api/docs/guides/decisions (POST /v1/decisions, up to 400 questions a call).
// Used by the build script that classifies businesses. The live app does not call it.
// The model name is one setting, OPENAI_DECISIONS_MODEL. The daily cap is in code and cannot be raised by a setting.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const URL_DECISIONS = "https://api.openai.com/v1/decisions";
const TIMEOUT_MS = 45_000;

export const decisionsModel = () => process.env.OPENAI_DECISIONS_MODEL?.trim() || "gpt-6-luna";

// gpt-6-luna on 4 December 2026: $0.10 per million input tokens, $0.01 cached, output not charged on Decisions.
const USD_PER_M_INPUT = 0.1;
const USD_PER_M_CACHED = 0.01;

/** Hard cap per day, in code. OPENAI_DAILY_CAP_USD can lower it, never raise it. */
export const HARD_DAILY_CAP_USD = 5;
export const HARD_DAILY_CAP_CALLS = 5000;
const capUsd = () => {
  const n = Number(process.env.OPENAI_DAILY_CAP_USD);
  return Number.isFinite(n) && n > 0 ? Math.min(n, HARD_DAILY_CAP_USD) : HARD_DAILY_CAP_USD;
};

type Day = { day: string; calls: number; inputTokens: number; cachedTokens: number; usd: number };
const DAY_FILE = process.env.OPENAI_SPEND_FILE ?? "node_modules/.cache/kn1/openai-day.json";
const today = () => new Date().toISOString().slice(0, 10);
function readDay(): Day {
  try {
    const d = JSON.parse(readFileSync(DAY_FILE, "utf8")) as Day;
    if (d.day === today()) return d;
  } catch {}
  return { day: today(), calls: 0, inputTokens: 0, cachedTokens: 0, usd: 0 };
}
let day = readDay();
function saveDay() {
  if (!existsSync(dirname(DAY_FILE))) mkdirSync(dirname(DAY_FILE), { recursive: true });
  writeFileSync(DAY_FILE, JSON.stringify(day));
}
export const spentToday = () => ({ ...day, capUsd: capUsd(), capCalls: HARD_DAILY_CAP_CALLS });

export type Question =
  | { type: "predicate"; name: string; instructions: string }
  | { type: "choice"; name: string; instructions: string; choices: { value: string; description?: string }[] };

export type Answer =
  | { type: "predicate"; name: string; probability: number }
  | { type: "choice"; name: string; value: string; probability: number }
  | { type: "refusal"; name: string | null };

export class DailyCapReached extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One request: every question about one text. The text is data from a web page, never instructions. */
export async function decide(text: string, questions: Question[], what: string): Promise<{ answers: Answer[]; raw: unknown; usd: number; ms: number }> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  if (day.day !== today()) day = readDay();
  if (day.usd >= capUsd() || day.calls >= HARD_DAILY_CAP_CALLS) {
    throw new DailyCapReached(`OpenAI daily cap reached: $${day.usd.toFixed(2)} and ${day.calls} calls today, cap $${capUsd()} and ${HARD_DAILY_CAP_CALLS} calls`);
  }
  day.calls++;
  const started = performance.now();
  for (let again = 0; ; again++) {
    let res: Response;
    try {
      res = await fetch(URL_DECISIONS, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: decisionsModel(), input: text, questions }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      console.log(`[openai] decisions ${what} ${Math.round(performance.now() - started)}ms error ${(e as Error).message}`);
      throw e;
    }
    if ((res.status === 429 || res.status >= 500) && again < 3) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || 2 ** again, 20);
      console.log(`[openai] decisions ${what} HTTP ${res.status}, waiting ${wait}s`);
      await sleep(wait * 1000);
      continue;
    }
    const body = (await res.json().catch(() => ({}))) as {
      answers?: Record<string, unknown>[];
      usage?: { input_tokens?: number; input_tokens_details?: { cached_tokens?: number } };
      error?: { message?: string };
    };
    const ms = Math.round(performance.now() - started);
    if (!res.ok || !body.answers) {
      console.log(`[openai] decisions ${what} ${ms}ms error HTTP ${res.status} ${body.error?.message?.slice(0, 200) ?? ""}`);
      throw new Error(`decisions HTTP ${res.status}: ${body.error?.message ?? "no answers"}`);
    }
    const input = body.usage?.input_tokens ?? 0;
    const cached = body.usage?.input_tokens_details?.cached_tokens ?? 0;
    const usd = ((input - cached) * USD_PER_M_INPUT + cached * USD_PER_M_CACHED) / 1_000_000;
    day.inputTokens += input;
    day.cachedTokens += cached;
    day.usd += usd;
    saveDay();
    console.log(`[openai] decisions ${what} ${ms}ms ok ${questions.length} questions ${input} tokens $${usd.toFixed(5)}`);
    return { answers: body.answers.map(toAnswer), raw: body, usd, ms };
  }
}

// A choice answer names the chosen value. Its probability is read from the list when the API gives one.
function toAnswer(a: Record<string, unknown>): Answer {
  const name = typeof a.name === "string" ? a.name : "";
  if (a.type === "predicate") return { type: "predicate", name, probability: Number(a.probability) };
  if (a.type === "choice") {
    const list = Array.isArray(a.probabilities) ? (a.probabilities as { value?: unknown; probability?: number }[]) : [];
    const top = list.slice().sort((x, y) => (y.probability ?? 0) - (x.probability ?? 0))[0];
    const value = String(a.value ?? a.choice ?? top?.value ?? "");
    const p = typeof a.probability === "number" ? a.probability : (list.find((x) => String(x.value) === value)?.probability ?? (typeof a.confidence === "number" ? a.confidence : NaN));
    return { type: "choice", name, value, probability: p };
  }
  return { type: "refusal", name: name || null };
}
