import { z } from "zod";
import { MemoryRedis, redisEnv, upstashClient, type RedisClient } from "@/store/redis-client";
import { cleanUrls } from "@/keenable/client";
import { timeMachine, type PageCopy, type TimeMachine } from "@/keenable/time-machine/time-machine";

// Which stored copy of the page a booking rested on. Written once per booking id, so a retry cannot move it.
export const PageReceiptSchema = z.object({
  bookingId: z.string(),
  url: z.url(),
  acquiredAt: z.iso.datetime({ offset: true }),
  recordedAt: z.iso.datetime({ offset: true }),
});
export type PageReceipt = z.infer<typeof PageReceiptSchema>;

const KEY = (bookingId: string) => `findland:tm:receipt:${bookingId}`;

const g = globalThis as typeof globalThis & { __findlandTmRedis?: RedisClient };
function redis(): RedisClient {
  if (!g.__findlandTmRedis) {
    const env = redisEnv();
    g.__findlandTmRedis = env ? upstashClient(env) : new MemoryRedis();
  }
  return g.__findlandTmRedis;
}

/**
 * Call when a booking is confirmed. `urls` are the pages its facts came from, best first (the fact's own page,
 * then the home page: deep pages often have no copies). Stores the newest copy at or before `at`.
 */
export async function recordReceipt(
  bookingId: string,
  urls: string[],
  at: string = new Date().toISOString(),
  deps: { tm?: TimeMachine; db?: RedisClient } = {},
): Promise<PageReceipt | null> {
  const tm = deps.tm ?? timeMachine();
  const db = deps.db ?? redis();
  const existing = await getReceipt(bookingId, db);
  if (existing) return existing;
  for (const url of cleanUrls(urls)) {
    let versions: string[];
    try {
      versions = await tm.versions(url);
    } catch {
      continue;
    }
    const acquiredAt = versions.find((v) => v <= at);
    if (!acquiredAt) continue;
    const receipt = PageReceiptSchema.parse({ bookingId, url, acquiredAt, recordedAt: new Date().toISOString() });
    const written = await db.set(KEY(bookingId), JSON.stringify(receipt), { nx: true });
    return written ? receipt : getReceipt(bookingId, db);
  }
  return null;
}

export async function getReceipt(bookingId: string, db: RedisClient = redis()): Promise<PageReceipt | null> {
  const raw = await db.get(KEY(bookingId));
  return raw ? PageReceiptSchema.parse(JSON.parse(raw)) : null;
}

/** "What your page said when this was booked": the stored copy, read back from Keenable. */
export async function whatThePageSaid(
  bookingId: string,
  deps: { tm?: TimeMachine; db?: RedisClient } = {},
): Promise<(PageCopy & { receipt: PageReceipt }) | null> {
  const receipt = await getReceipt(bookingId, deps.db ?? redis());
  if (!receipt) return null;
  const [copy] = await (deps.tm ?? timeMachine()).read([receipt.url], receipt.acquiredAt, 8000);
  return copy ? { ...copy, receipt } : null;
}
