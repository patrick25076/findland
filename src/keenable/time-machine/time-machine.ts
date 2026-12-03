import { z } from "zod";
import { cleanUrls } from "@/keenable/client";

// Keenable Time Machine: the stored copies of a page. No SDK method exists, so plain HTTP.
const BASE = "https://api.keenable.ai/v1/time-machine";
const TIMEOUT_MS = 10_000;
export const HISTORY_FROM = "2025-01-01T00:00:00Z";

const VersionsSchema = z.object({
  versions: z.array(z.object({ acquired_at: z.iso.datetime({ offset: true }) })),
});

const FetchSchema = z.object({
  results: z.array(
    z.object({
      url: z.string(),
      status: z.string(),
      acquired_at: z.string().optional(),
      title: z.string().optional(),
      content: z.string().optional(),
    }),
  ),
});

export type PageCopy = { url: string; acquiredAt: string; title?: string; text: string };

export interface TimeMachine {
  /** acquired_at of the monthly copies since HISTORY_FROM, newest first. */
  versions(url: string): Promise<string[]>;
  /** The newest copy of each page captured at or before asOf. Pages with no such copy are left out. */
  read(urls: string[], asOf: string, maxChars?: number): Promise<PageCopy[]>;
}

export class KeenableTimeMachine implements TimeMachine {
  constructor(private apiKey: string) {}

  private async post(path: string, body: unknown, what: string): Promise<unknown> {
    const started = performance.now();
    try {
      const res = await fetch(`${BASE}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": this.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      console.log(`[keenable] time-machine ${what} ${Math.round(performance.now() - started)}ms ok`);
      return json;
    } catch (err) {
      console.log(
        `[keenable] time-machine ${what} ${Math.round(performance.now() - started)}ms error ${(err as Error).message}`,
      );
      throw err;
    }
  }

  async versions(url: string): Promise<string[]> {
    const [clean] = cleanUrls([url]);
    if (!clean) return [];
    const body = { url: clean, from: HISTORY_FROM, collapse: "month", limit: 100 };
    const res = VersionsSchema.parse(await this.post("versions", body, `versions ${clean}`));
    return res.versions.map((v) => v.acquired_at).sort((a, b) => b.localeCompare(a));
  }

  async read(urls: string[], asOf: string, maxChars = 8000): Promise<PageCopy[]> {
    const clean = cleanUrls(urls);
    if (clean.length === 0) return [];
    const body = { urls: clean, as_of: asOf, content: { max_chars: maxChars } };
    const res = FetchSchema.parse(await this.post("fetch", body, `fetch ${clean.length} as_of ${asOf}`));
    return res.results
      .filter((r) => r.status === "ok" && r.acquired_at)
      .map((r) => ({ url: r.url, acquiredAt: r.acquired_at!, title: r.title, text: r.content ?? "" }));
  }
}

// Fixed copies for when the network or the key is missing. Keyed by cleaned url.
export class FakeTimeMachine implements TimeMachine {
  constructor(private pages: Record<string, { acquiredAt: string; text: string }[]> = FAKE_PAGES) {}

  async versions(url: string): Promise<string[]> {
    const [clean] = cleanUrls([url]);
    return (this.pages[clean] ?? []).map((c) => c.acquiredAt).sort((a, b) => b.localeCompare(a));
  }

  async read(urls: string[], asOf: string): Promise<PageCopy[]> {
    return cleanUrls(urls).flatMap((url) => {
      const copy = (this.pages[url] ?? [])
        .filter((c) => c.acquiredAt <= asOf)
        .sort((a, b) => b.acquiredAt.localeCompare(a.acquiredAt))[0];
      return copy ? [{ url, acquiredAt: copy.acquiredAt, text: copy.text }] : [];
    });
  }
}

const FAKE_PAGES: Record<string, { acquiredAt: string; text: string }[]> = {
  "https://northwind-huskies.example": [
    { acquiredAt: "2025-07-12T08:00:00Z", text: "Northwind Husky Farm. Husky safaris near Rovaniemi. Call +358 40 000 0000." },
    { acquiredAt: "2026-11-01T08:00:00Z", text: "Northwind Husky Farm. Husky safari, 2 hours. Call +358 40 000 0000." },
  ],
  "https://northwind-huskies.example/safaris": [
    { acquiredAt: "2026-10-01T08:00:00Z", text: "Husky safari, 2 hours, €139 per adult. Call us to book your safari." },
    { acquiredAt: "2026-11-20T08:00:00Z", text: "Husky safari, 2 hours, €145 per adult. Call us to book your safari." },
  ],
  "https://northwind-huskies.example/contact": [
    { acquiredAt: "2025-09-01T08:00:00Z", text: "Phone +358 40 000 0000, bookings@northwind-huskies.example" },
  ],
};

let instance: TimeMachine | undefined;
export function timeMachine(): TimeMachine {
  const key = process.env.KEENABLE_API_KEY;
  instance ??= process.env.USE_REAL_KEENABLE === "1" && key ? new KeenableTimeMachine(key) : new FakeTimeMachine();
  return instance;
}
