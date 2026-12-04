// One gate for every Keenable request in this process. The speed is one setting: KEENABLE_RPS, default 10
// (Keenable's default for an organisation, https://docs.keenable.ai/rate-limits). A fetch of up to 20
// pages counts as one request. When Keenable answers 429 it says how long to wait: every request of this
// process waits that long, then the refused one is sent again.

import { defaultCounter } from "@/safe/limits";
import { KEENABLE_PER_DAY, spendGate } from "@/safety/spend";

// sec1: a hard cap per day for the whole site, in code. Past it Keenable is not called and the caller sees the
// same answer as when Keenable itself says "too many": the tool says it could not read right now.
const daily = spendGate("keenable", KEENABLE_PER_DAY, defaultCounter);

const DEFAULT_RPS = 10;
const MAX_WAIT_MS = 10_000;
const MAX_AGAIN = 2;

export function keenableRps(): number {
  const n = Number(process.env.KEENABLE_RPS);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 500) : DEFAULT_RPS;
}

type Gate = { stamps: number[]; pausedUntil: number; installed: boolean; sent: number; refused: number; waitedMs: number };
const g = globalThis as typeof globalThis & { __keenableGate?: Gate };
const gate: Gate = (g.__keenableGate ??= { stamps: [], pausedUntil: 0, installed: false, sent: 0, refused: 0, waitedMs: 0 });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function acquire(): Promise<void> {
  const started = Date.now();
  for (;;) {
    const now = Date.now();
    if (now < gate.pausedUntil) {
      await sleep(gate.pausedUntil - now);
      continue;
    }
    while (gate.stamps.length && now - gate.stamps[0] >= 1000) gate.stamps.shift();
    if (gate.stamps.length < keenableRps()) {
      gate.stamps.push(now);
      gate.sent++;
      gate.waitedMs += now - started;
      return;
    }
    await sleep(1000 - (now - gate.stamps[0]) + 5);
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

/** Seconds Keenable asked us to wait, from the Retry-After header. Undefined when it gave none. */
export function retryAfterMs(res: Response): number | undefined {
  const s = Number(res.headers.get("retry-after"));
  return Number.isFinite(s) && s >= 0 && res.headers.has("retry-after") ? Math.min(Math.max(s, 0.2) * 1000, MAX_WAIT_MS) : undefined;
}

/** What the gate did since this process started. */
export function keenableGateStats() {
  return { rps: keenableRps(), sent: gate.sent, refused: gate.refused, waitedMs: gate.waitedMs };
}

/** Gate every Keenable request in this process. Safe to call many times. */
export function limitKeenable(): void {
  if (gate.installed) return;
  gate.installed = true;
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (!isKeenable(input)) return original(input, init);
    // A Request object can be sent only once, so only a plain address with its options is sent again.
    const canRepeat = typeof input === "string" || input instanceof URL;
    if (!daily.allow()) return Response.json({ code: "daily_cap", message: `Findland's own cap of ${KEENABLE_PER_DAY} Keenable requests a day is reached` }, { status: 429 });
    for (let again = 0; ; again++) {
      await acquire();
      const res = await original(input, init);
      if (res.status !== 429) return res;
      const wait = retryAfterMs(res);
      gate.refused++;
      if (wait !== undefined) gate.pausedUntil = Math.max(gate.pausedUntil, Date.now() + wait);
      // The body names the limit that was hit, such as "10 requests per second".
      const said = await res
        .clone()
        .json()
        .then((j: { message?: string; code?: string }) => `${j.code ?? ""} ${j.message ?? ""}`.trim().slice(0, 160))
        .catch(() => "");
      console.log(
        `[keenable] limit 429 "${said}" our setting ${keenableRps()} a second, wait ${wait === undefined ? "not given" : `${wait}ms`}` +
          `${wait !== undefined && canRepeat && again < MAX_AGAIN ? ", sending again" : ""}`,
      );
      if (wait === undefined || !canRepeat || again >= MAX_AGAIN || init?.signal?.aborted) return res;
    }
  }) as typeof fetch;
}
