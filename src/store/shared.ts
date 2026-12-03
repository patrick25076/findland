import type { Store } from "@/contracts/store";
import { huskyFarm } from "@/fakes/husky-farm";
import { MemoryRedis, redisEnv, upstashClient } from "@/store/redis-client";
import { RedisStore } from "@/store/redis-store";

// The one Store every route uses. Upstash Redis when its env pair is set, so every Vercel instance
// sees the same doors, bookings and log. Without it: one process's memory, fine only for local dev.
export type SharedStore = Store & {
  seen(key: string): Promise<boolean>;
  markSeen(key: string): Promise<void>;
  getCached(key: string): Promise<string | null>;
  setCached(key: string, value: string, seconds: number): Promise<void>;
};
export type StoreStatus = { kind: "redis" | "memory"; shared: boolean; note: string };

function build(): { store: SharedStore; status: StoreStatus } {
  const env = redisEnv();
  if (env) {
    return {
      store: new RedisStore(upstashClient(env), [huskyFarm]),
      status: { kind: "redis", shared: true, note: "Upstash Redis, keys findland:*" },
    };
  }
  console.log("store memory: no KV_REST_API_* or UPSTASH_REDIS_REST_* env, data is per instance");
  return {
    store: new RedisStore(new MemoryRedis(), [huskyFarm], "memory"),
    status: {
      kind: "memory",
      shared: false,
      note: "in-memory fallback: set KV_REST_API_URL/TOKEN or UPSTASH_REDIS_REST_URL/TOKEN to share data",
    },
  };
}

const g = globalThis as typeof globalThis & { __findlandStore?: ReturnType<typeof build> };
const built = (g.__findlandStore ??= build());

export const sharedStore: SharedStore = built.store;
export const storeStatus = (): StoreStatus => built.status;
