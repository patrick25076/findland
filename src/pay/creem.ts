import { creemTarget, type CreemMode, type Env } from "@/pay/mode";

const TIMEOUT_MS = 10_000;

export class PayError extends Error {
  constructor(
    public status: number,
    public body: string,
    what: string,
  ) {
    super(`creem ${what} failed: HTTP ${status}`);
  }
}

export type PayDeps = { env?: Env; fetcher?: typeof fetch };

/** One CREEM call for the sales products, in the mode the switch says. Logs one line, never the key. */
export async function payCreem<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  deps: PayDeps = {},
): Promise<{ data: T; mode: CreemMode }> {
  const target = creemTarget(deps.env ?? process.env);
  const what = `${method} ${path.split("?")[0]}`;
  const started = Date.now();
  let status = 0;
  try {
    const res = await (deps.fetcher ?? fetch)(target.base + path, {
      method,
      headers: { "x-api-key": target.apiKey, "content-type": "application/json", "user-agent": "findland-pay/1.0" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    status = res.status;
    const text = await res.text();
    if (!res.ok) throw new PayError(res.status, text, what);
    return { data: JSON.parse(text) as T, mode: target.mode };
  } finally {
    console.log(`[creem ${target.mode}] ${what} ${Date.now() - started}ms ${status >= 200 && status < 300 ? "ok" : `error ${status}`}`);
  }
}
