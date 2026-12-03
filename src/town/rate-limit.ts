// Team limit is 10 Keenable requests per second for the whole organisation. The town builder keeps itself to 8.
const PER_SECOND = 8;

type Limiter = { stamps: number[]; installed: boolean };
const g = globalThis as typeof globalThis & { __keenableLimiter?: Limiter };
const limiter: Limiter = (g.__keenableLimiter ??= { stamps: [], installed: false });

async function acquire(): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (limiter.stamps.length && now - limiter.stamps[0] >= 1000) limiter.stamps.shift();
    if (limiter.stamps.length < PER_SECOND) {
      limiter.stamps.push(now);
      return;
    }
    await new Promise((r) => setTimeout(r, 1000 - (now - limiter.stamps[0]) + 5));
  }
}

function isKeenable(input: Parameters<typeof fetch>[0]): boolean {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  try {
    return new URL(raw).hostname.endsWith("keenable.ai");
  } catch {
    return false;
  }
}

/** Gate every Keenable request in this process. Must run before the Keenable client is first created. */
export function limitKeenable(): void {
  if (limiter.installed) return;
  limiter.installed = true;
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (isKeenable(input)) await acquire();
    return original(input, init);
  }) as typeof fetch;
}
