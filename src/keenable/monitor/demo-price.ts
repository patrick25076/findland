import { MemoryRedis, redisEnv, upstashClient, type RedisClient } from "@/store/redis-client";

// The one editable value on /demo-business, kept in the shared Redis so every instance serves the same page.
const KEY = "findland:demo-business:leak-repair-price";
export const DEFAULT_PRICE_EUR = 89;

const g = globalThis as typeof globalThis & { __demoPriceRedis?: RedisClient };
function redis(): RedisClient {
  if (!g.__demoPriceRedis) {
    const env = redisEnv();
    g.__demoPriceRedis = env ? upstashClient(env) : new MemoryRedis();
  }
  return g.__demoPriceRedis;
}

export async function getDemoPrice(): Promise<number> {
  const v = Number(await redis().get(KEY));
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_PRICE_EUR;
}

export async function setDemoPrice(eur: number): Promise<void> {
  await redis().set(KEY, String(eur));
}

export const DEMO_DOOR_ID = "door-demo-business";
