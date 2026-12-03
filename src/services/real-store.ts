import type { Store } from "@/contracts/store";
import { sharedStore, storeStatus } from "@/store/shared";

export function realStore(): Store {
  if (storeStatus().kind !== "redis") {
    throw new Error("USE_REAL_STORE is on but KV_REST_API_URL/TOKEN or UPSTASH_REDIS_REST_URL/TOKEN is missing");
  }
  return sharedStore;
}
