// Keenable Time Machine over plain HTTP for the price history build. Counts every call in a json file.
// Listing versions is free. Reading one copy is billed.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const BASE = "https://api.keenable.ai/v1/time-machine";
const COUNT_FILE = process.env.PRICE_CALLS_FILE ?? "scripts/prices/calls.json";
const counts = existsSync(COUNT_FILE) ? JSON.parse(readFileSync(COUNT_FILE, "utf8")) : {};

export function count(kind, n = 1) {
  counts[kind] = (counts[kind] ?? 0) + n;
  writeFileSync(COUNT_FILE, JSON.stringify(counts, null, 1) + "\n");
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(path, body) {
  const key = process.env.KEENABLE_API_KEY;
  if (!key) throw new Error("KEENABLE_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    const t0 = Date.now();
    const res = await fetch(`${BASE}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    console.error(`[keenable] time-machine ${path} ${Date.now() - t0}ms ${res.ok ? "ok" : `error ${res.status}`}`);
    if (res.status === 429 && attempt < 3) {
      await sleep(3000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }
}

/** Capture times of one url, one per month, oldest first. */
export async function versions(url, from) {
  count("versions");
  const res = await post("versions", { url, from, collapse: "month", limit: 100 });
  return (res.versions ?? []).map((v) => v.acquired_at).sort();
}

/** The copy of one page at or before asOf, or null when none was kept. */
export async function readCopy(url, asOf, maxChars = 30000) {
  count("copiesRead");
  const res = await post("fetch", { urls: [url], as_of: asOf, content: { max_chars: maxChars } });
  const r = (res.results ?? [])[0];
  if (!r || r.status !== "ok" || !r.acquired_at) return null;
  return { url: r.url, acquiredAt: r.acquired_at, title: r.title ?? "", text: r.content ?? "" };
}
