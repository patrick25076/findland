import { Keenable, type Page, type SearchResult } from "keenable";
import { limitKeenable } from "@/keenable/limit";

limitKeenable();

const TIMEOUT_MS = 20_000;

let client: Keenable | undefined;
function keenable(): Keenable {
  client ??= new Keenable({ clientSource: "findland", timeoutMs: TIMEOUT_MS, maxRetries: 0 });
  return client;
}

function logCall(what: string, started: number, ok: boolean, detail = "") {
  const ms = Math.round(performance.now() - started);
  console.log(`[keenable] ${what} ${ms}ms ${ok ? "ok" : "error"}${detail ? ` ${detail}` : ""}`);
}

export type SearchOpts = { site?: string; maxResults?: number };

export async function search(query: string, opts: SearchOpts = {}): Promise<SearchResult[]> {
  const started = performance.now();
  const what = `search "${query}"${opts.site ? ` site=${opts.site}` : ""}`;
  try {
    const res = await keenable().search(query, {
      mode: "realtime",
      maxResults: opts.maxResults ?? 10,
      site: opts.site,
      snippetMaxLength: 300,
      disableCards: true,
      maxRetries: 1,
    });
    logCall(what, started, true, `${res.results.length} results`);
    return res.results;
  } catch (err) {
    logCall(what, started, false, (err as Error).message);
    throw err;
  }
}

/** Lower-case host, no trailing slash, no fragment, no duplicates. A duplicate fails the whole fetch with 400. */
export function cleanUrls(urls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    let u: URL;
    try {
      u = new URL(raw);
    } catch {
      continue;
    }
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    const s = u.toString().replace(/\/+$/, "");
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

export async function fetchWithSchema(
  urls: string[],
  schema: Record<string, unknown>,
  opts: { live?: boolean } = {},
): Promise<Page[]> {
  const clean = cleanUrls(urls);
  const started = performance.now();
  const what = `fetch ${clean.length} pages`;
  try {
    // live: read from the site now, never Keenable's stored copy.
    const res = await keenable().fetch(clean, { schema, maxChars: 20_000, ...(opts.live ? { maxAgeHours: 0 } : {}) });
    const failed = res.results.filter((p) => p.error || p.answerError).length;
    logCall(what, started, true, `${clean.length - failed} read, ${failed} failed`);
    return res.results;
  } catch (err) {
    logCall(what, started, false, (err as Error).message);
    throw err;
  }
}
