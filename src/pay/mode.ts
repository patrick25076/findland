// ONE SWITCH for real money. Test mode unless CREEM_MODE=live AND a live key AND a live webhook secret are
// all set. Any one missing: test mode, and the live API address is never built.
// The demo farm's credit wallet (src/creem) is not touched by this: it stays on the test API always.

export type Env = Record<string, string | undefined>;
export type CreemMode = "test" | "live";

const TEST_BASE = "https://test-api.creem.io";
const LIVE_BASE = "https://api.creem.io";

const liveKey = (env: Env) => {
  const key = env.CREEM_LIVE_API_KEY?.trim();
  // A test key in the live slot is a mistake, never a reason to call the live API.
  return key && key.startsWith("creem_") && !key.startsWith("creem_test_") ? key : undefined;
};

export function creemMode(env: Env = process.env): CreemMode {
  const asked = env.CREEM_MODE?.trim().toLowerCase() === "live";
  return asked && liveKey(env) && env.CREEM_LIVE_WEBHOOK_SECRET?.trim() ? "live" : "test";
}

export const isLive = (env: Env = process.env) => creemMode(env) === "live";

export type CreemTarget = { mode: CreemMode; base: string; apiKey: string };

/** Where a payment call goes and with which key. Throws when the key of the current mode is missing. */
export function creemTarget(env: Env = process.env): CreemTarget {
  if (creemMode(env) === "live") return { mode: "live", base: LIVE_BASE, apiKey: liveKey(env)! };
  const key = env.CREEM_TEST_API_KEY?.trim();
  if (!key) throw new Error("CREEM_TEST_API_KEY is not set");
  if (!key.startsWith("creem_test_")) throw new Error("CREEM_TEST_API_KEY is not a test key; refusing to use it");
  return { mode: "test", base: TEST_BASE, apiKey: key };
}

/** The webhook secrets that may sign an event, each with the mode it proves. The current mode comes first. */
export function webhookSecrets(env: Env = process.env): { mode: CreemMode; secret: string }[] {
  const out: { mode: CreemMode; secret: string }[] = [];
  if (creemMode(env) === "live") out.push({ mode: "live", secret: env.CREEM_LIVE_WEBHOOK_SECRET!.trim() });
  const test = env.CREEM_WEBHOOK_SECRET?.trim();
  if (test) out.push({ mode: "test", secret: test });
  return out;
}

export function payConfigured(env: Env = process.env): boolean {
  try {
    creemTarget(env);
    return true;
  } catch {
    return false;
  }
}
