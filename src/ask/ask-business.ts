import { Keenable } from "keenable";
import { z } from "zod";
import { AskAnswerSchema, type AskAnswer, type AskContact, type AskQuote } from "@/contracts/ask-answer";
import { DoorSchema, type Door } from "@/contracts/door";
import { cleanUrls, search } from "@/keenable/client";
import { sharedStore } from "@/store/shared";
import rovaniemi from "../../data/towns/rovaniemi.json";

// ask_business: one question about one business, answered only from the business's own pages, read now.
// Keenable site search finds the pages, one Keenable fetch reads them with the question as the prompt.
// An answer counts only when its quoted sentence is really on the page. Otherwise: "their site does not say".

export const AskInput = z.object({
  doorId: z.string().min(1).describe("Door id from find_businesses"),
  question: z
    .string()
    .min(3)
    .max(300)
    .describe('One question about this business, e.g. "Is hotel pickup included?" or "Can children under 5 come?"'),
});

export const CACHE_SECONDS = 15 * 60;
const MAX_PAGES = 3;
const GENERAL_PAGE = /faq|info|general|terms|conditions|policy|ukk|usein|ehdot|tietoa/i;
const FETCH_TIMEOUT_MS = 9000;

const PageAnswerSchema = z.object({
  stated: z.union([z.boolean(), z.string()]).optional(),
  answer: z.string().optional(),
  quote: z.string().optional(),
});

const PAGE_SCHEMA = {
  type: "object",
  properties: {
    stated: { type: "boolean", description: "true only if this page itself answers the question" },
    answer: { type: "string", description: "Short answer in English, only from this page. NOT STATED if the page does not say" },
    quote: { type: "string", description: "The exact sentence from this page that answers it, copied word for word. Empty if not stated" },
  },
  required: ["stated", "answer", "quote"],
};

export type AskDeps = {
  getDoor(id: string): Promise<Door | null>;
  search(query: string, site: string): Promise<{ url: string }[]>;
  fetchAnswers(urls: string[], prompt: string): Promise<FetchedPage[]>;
  cache: { getCached(key: string): Promise<string | null>; setCached(key: string, value: string, seconds: number): Promise<void> };
};

export type FetchedPage = { url: string; content: string; structured?: unknown; error?: string };

const STOP = new Set(
  "a an the is are was were do does did can could will would should you your yours we our us i me my it its of to in on at for from by with and or if any there this that what which who whom when where how much many have has be been about".split(
    " ",
  ),
);

export function keywords(question: string): string {
  return question
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .join(" ");
}

const EMPTY = new Set(["", "null", "unknown", "none", "n/a", "not stated", "not_stated", "notstated", "no information"]);
const isEmpty = (v: string | undefined) => !v || EMPTY.has(v.trim().toLowerCase().replace(/[.\s]+$/, ""));

// Lower-case words only, so markdown, line breaks and curly quotes do not stop a match.
function flat(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function quoteIsOnPage(quote: string, content: string): boolean {
  const q = flat(quote);
  if (q.length < 8) return false;
  const page = flat(content);
  if (page.includes(q)) return true;
  // Long quotes: the model may drop a word in the middle. Both ends must still be on the page.
  return q.length >= 60 && page.includes(q.slice(0, 40)) && page.includes(q.slice(-25));
}

function siteOf(website: string): string {
  return new URL(website).hostname.toLowerCase().replace(/^www\./, "");
}

function contactsOf(door: Door): AskContact[] {
  const out: AskContact[] = [];
  for (const way of ["phone", "email"] as const) {
    const fact = door.facts.find((f) => f.about === way && !isEmpty(f.value));
    const value = fact?.value ?? door[way];
    if (value && !isEmpty(value)) out.push({ way, value, sourceUrl: fact?.sourceUrl ?? door.website });
  }
  return out;
}

export function promptFor(question: string): string {
  return [
    `Question about this business: ${question}`,
    "Answer only from this page. Do not use general knowledge and do not guess.",
    "Quote the sentence from the page that answers it, word for word.",
    "Say only what the page says. Do not turn a limit or a condition into a plain yes or no.",
    "If this page does not answer it, say NOT STATED and set stated to false.",
  ].join("\n");
}

export const cacheKey = (doorId: string, question: string) => `ask:${doorId}|${flat(question)}`;

function sayNotStated(door: Door, contacts: AskContact[], pages: number): string {
  const how = contacts.map((c) => `${c.way} ${c.value}${c.sourceUrl ? ` (${c.sourceUrl})` : ""}`).join(", or ");
  const read = pages ? `We read ${pages} of their pages just now and none says.` : "We found no page of theirs about it.";
  return `The website of ${door.name} does not say. ${read} ${how ? `Ask them: ${how}.` : "We have no phone or email for them."}`;
}

export async function askBusiness(input: z.infer<typeof AskInput>, deps: AskDeps = defaultDeps()): Promise<AskAnswer | { error: string }> {
  const t0 = performance.now();
  const question = input.question.trim();
  const key = cacheKey(input.doorId, question);
  const [door, hit] = await Promise.all([deps.getDoor(input.doorId), deps.cache.getCached(key).catch(() => null)]);
  if (!door) return { error: `No business with id ${input.doorId}. Use find_businesses first.` };
  if (hit) {
    const parsed = AskAnswerSchema.safeParse(JSON.parse(hit));
    if (parsed.success) return { ...parsed.data, cached: true, ms: Math.round(performance.now() - t0) };
  }

  const contacts = contactsOf(door);
  const base = { doorId: door.id, name: door.name, question };
  const finish = async (a: Omit<AskAnswer, "doorId" | "name" | "question" | "readAt" | "ms" | "cached">) => {
    const out = AskAnswerSchema.parse({
      ...base,
      ...a,
      readAt: new Date().toISOString(),
      ms: Math.round(performance.now() - t0),
      cached: false,
    });
    await deps.cache.setCached(key, JSON.stringify(out), CACHE_SECONDS).catch((e: unknown) => console.log(`ask cache set error ${String(e)}`));
    return out;
  };

  if (!door.website) {
    return finish({ stated: false, askThem: contacts, pagesRead: [], line: sayNotStated(door, contacts, 0) });
  }

  const site = siteOf(door.website);
  const kw = keywords(question) || question;
  const queries = [...new Set([question, kw, `${kw} FAQ information`])];
  const found = await Promise.allSettled(queries.map((q) => deps.search(q, site)));
  if (found.every((r) => r.status === "rejected")) {
    return { error: `Could not search ${site} right now. Try again in a moment.` };
  }
  const lists = found.map((r) => (r.status === "fulfilled" ? r.value.map((x) => x.url) : []));
  const ranked: string[] = [];
  for (let i = 0; i < 3; i++) for (const l of lists) if (l[i]) ranked.push(l[i]);
  const urls = cleanUrls(ranked.filter((u) => siteOf(u) === site)).slice(0, MAX_PAGES);
  if (!urls.length) {
    return finish({ stated: false, askThem: contacts, pagesRead: [], line: sayNotStated(door, contacts, 0) });
  }

  let pages: FetchedPage[];
  try {
    pages = await deps.fetchAnswers(urls, promptFor(question));
  } catch (e) {
    return { error: `Could not read ${site} right now (${e instanceof Error ? e.message : String(e)}). Try again in a moment.` };
  }
  const read = pages.filter((p) => !p.error);
  if (!read.length) return { error: `None of ${site}'s pages could be read right now. Try again in a moment.` };

  // A page counts as read only when Keenable made an answer for it. No answer is not "does not say".
  const answered = read.filter((p) => PageAnswerSchema.safeParse(p.structured).success && p.structured);
  if (!answered.length) {
    return { error: `Keenable read ${site} but could not answer from its pages right now. Try again in a moment.` };
  }

  const answers: AskQuote[] = [];
  for (const p of answered) {
    const s = PageAnswerSchema.safeParse(p.structured);
    if (!s.success) continue;
    const { stated, answer, quote } = s.data;
    if (stated === false || stated === "false" || isEmpty(answer) || isEmpty(quote)) continue;
    if (/not stated/i.test(answer!)) continue;
    if (!quoteIsOnPage(quote!, p.content)) {
      console.log(`ask quote not on page ${p.url}: "${quote!.slice(0, 80)}"`);
      continue;
    }
    answers.push({ answer: answer!.trim(), quote: quote!.trim(), sourceUrl: p.url });
  }

  const pagesRead = answered.map((p) => p.url);
  if (!answers.length) {
    return finish({ stated: false, askThem: contacts, pagesRead, line: sayNotStated(door, contacts, answered.length) });
  }
  // A general page (FAQ, info, terms) speaks for the whole business, one tour's page only for that tour.
  const general = (u: string) => (GENERAL_PAGE.test(new URL(u).pathname) ? 0 : 1);
  const [first, ...rest] = answers.sort((a, b) => general(a.sourceUrl) - general(b.sourceUrl));
  return finish({
    stated: true,
    ...first,
    alsoOn: rest.length ? rest : undefined,
    pagesRead,
    line: `The website of ${door.name} says: "${first.quote}" (${first.sourceUrl})`,
  });
}

// Real services: the shared store, then the town file, and Keenable.

const TOWN_DOORS = new Map<string, unknown>(
  (rovaniemi as { doors: { id: string }[] }).doors.map((d) => [d.id, d] as [string, unknown]),
);

async function realGetDoor(id: string): Promise<Door | null> {
  const stored = await sharedStore.getDoor(id).catch(() => null);
  if (stored) return stored;
  const raw = TOWN_DOORS.get(id);
  const p = raw ? DoorSchema.safeParse(raw) : null;
  return p?.success ? p.data : null;
}

let client: Keenable | undefined;

async function realFetchAnswers(urls: string[], prompt: string): Promise<FetchedPage[]> {
  client ??= new Keenable({ clientSource: "findland", timeoutMs: FETCH_TIMEOUT_MS, maxRetries: 0 });
  const clean = cleanUrls(urls);
  const started = performance.now();
  try {
    const res = await client.fetch(clean, { prompt, schema: PAGE_SCHEMA, maxChars: 15_000 });
    const failed = res.results.filter((p) => p.error).length;
    const noAnswer = res.results.filter((p) => !p.error && p.answerError).map((p) => p.answerError?.code ?? "?");
    console.log(
      `[keenable] ask fetch ${clean.length} pages ${Math.round(performance.now() - started)}ms ok ${failed} failed` +
        (noAnswer.length ? ` ${noAnswer.length} without answer (${noAnswer.join(", ")})` : ""),
    );
    return res.results.map((p) => ({
      url: p.url,
      content: p.content ?? "",
      structured: p.structured,
      error: p.error ? String(p.error.message ?? p.error.code ?? "error") : undefined,
    }));
  } catch (e) {
    console.log(`[keenable] ask fetch ${clean.length} pages ${Math.round(performance.now() - started)}ms error ${(e as Error).message}`);
    throw e;
  }
}

export function defaultDeps(): AskDeps {
  return {
    getDoor: realGetDoor,
    search: (q, site) => search(q, { site, maxResults: 3 }),
    fetchAnswers: realFetchAnswers,
    cache: sharedStore,
  };
}
