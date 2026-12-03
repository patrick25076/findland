import type { Store } from "@/contracts/store";
import { notBuilt } from "@/services/guard";

// Task s1 replaces this body with the Upstash store.
export function realStore(): Store {
  return notBuilt("USE_REAL_STORE", "s1-shared-store");
}
