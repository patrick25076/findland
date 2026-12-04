// Every monthly copy of one page from Keenable Time Machine, plus today's page read live. Cached on disk,
// so a rerun costs nothing. The cache is outside git: page text is the operator's, only short quotes are kept.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { count, readCopy, sleep, versions } from "./tm.mjs";

const CACHE = process.env.PRICE_CACHE ?? "node_modules/.cache/prices";
export const FROM = "2024-11-01T00:00:00Z";
mkdirSync(CACHE, { recursive: true });

const file = (url, tag) => `${CACHE}/${createHash("sha1").update(url).digest("hex").slice(0, 16)}-${tag}.json`;
const load = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined);
const save = (f, v) => (writeFileSync(f, JSON.stringify(v)), v);

export async function versionsOf(url) {
  const f = file(url, "versions");
  return load(f) ?? save(f, await versions(url, FROM));
}

/** Monthly copies, oldest first. A month with no readable copy is left out. */
export async function copiesOf(url) {
  const out = [];
  for (const at of await versionsOf(url)) {
    const f = file(url, at.replace(/[^0-9]/g, ""));
    let copy = load(f);
    if (copy === undefined) {
      copy = save(f, await readCopy(url, at));
      await sleep(250);
    }
    if (copy) out.push(copy);
  }
  return out;
}

/** Today's page, read from the site now through Keenable fetch. One read per url per day. */
export async function liveOf(url) {
  const f = file(url, `live-${new Date().toISOString().slice(0, 10)}`);
  const cached = load(f);
  if (cached !== undefined) return cached;
  count("liveReads");
  const key = process.env.KEENABLE_API_KEY;
  const t0 = Date.now();
  try {
    const res = await fetch(`https://api.keenable.ai/v1/fetch${key ? "" : "/public"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { "X-API-Key": key } : { "X-Keenable-Title": "findland" }) },
      body: JSON.stringify({ urls: [url], content: { max_chars: 30000 }, retrieval: { max_age_hours: 0 } }),
      signal: AbortSignal.timeout(40_000),
    });
    console.error(`[keenable] fetch live ${url} ${Date.now() - t0}ms ${res.ok ? "ok" : `error ${res.status}`}`);
    if (!res.ok) return null;
    const r = ((await res.json()).results ?? [])[0];
    if (!r || r.error || !r.content) return save(f, null);
    return save(f, { url, acquiredAt: new Date().toISOString(), title: r.title ?? "", text: r.content, live: true });
  } catch (e) {
    console.error(`[keenable] fetch live ${url} ${Date.now() - t0}ms error ${String(e)}`);
    return null;
  }
}
