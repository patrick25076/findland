const BASE = "https://test-api.creem.io";
const TIMEOUT_MS = 10_000;

export class CreemError extends Error {
  constructor(
    public status: number,
    public body: string,
    what: string,
  ) {
    super(`creem ${what} failed: HTTP ${status}`);
  }
  get code(): string | undefined {
    try {
      return JSON.parse(this.body)?.error?.code;
    } catch {
      return undefined;
    }
  }
}

export function testKey(): string {
  const key = process.env.CREEM_TEST_API_KEY;
  if (!key) throw new Error("CREEM_TEST_API_KEY is not set");
  if (!key.startsWith("creem_test_")) throw new Error("CREEM_TEST_API_KEY is not a test key; refusing to use it");
  return key;
}

export type CreemResponse<T> = { data: T; replay: boolean };

export async function creem<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<CreemResponse<T>> {
  const what = `${method} ${path.split("?")[0]}`;
  const started = Date.now();
  let status = 0;
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "x-api-key": testKey(),
        "content-type": "application/json",
        "user-agent": "findland-wallet/1.0",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    status = res.status;
    const text = await res.text();
    if (!res.ok) throw new CreemError(res.status, text, what);
    return { data: JSON.parse(text) as T, replay: res.headers.get("x-idempotent-replay") === "true" };
  } finally {
    console.log(`[creem] ${what} ${Date.now() - started}ms ${status >= 200 && status < 300 ? "ok" : `error ${status}`}`);
  }
}
