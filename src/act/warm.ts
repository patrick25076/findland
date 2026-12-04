import { actRemoteScript } from "../../browser/boat/act-remote";
import type { BoatMachines } from "../../browser/boat/machines";
import { sharedLimitStore, type LimitStore } from "@/availability/limits";
import { MACHINE_SECONDS } from "@/act/rules";
import type { FindCache } from "@/find/fast-find";
import { sharedStore } from "@/store/shared";

// A warm machine: one boat machine with the browser driver already installed and the run script in place, kept
// ready while the stage switch is on, so a run starts without waiting for a machine. It holds no job and no
// guest detail: those arrive only when a run takes it. It is taken once, never reused, and the next one is
// prepared while the run waits for its yes. Off by default. The switch turns itself off after 30 minutes.

export const ACT_DIR = "/home/user/act";
export const WARM_MINUTES = 30;
/** The warm machine's Chrome listens here, on the machine itself only. */
export const WARM_CDP_PORT = 9222;
/** The warm machine stops by itself after this, if nobody takes it. A run that takes it gets a full run lifetime. */
export const WARM_MACHINE_SECONDS = 40 * 60;
const SWITCH = "act:warm:until";
const READY = "act:warm:ready";

export type WarmState = { on: boolean; until: string | null; ready: boolean };

export async function warmUntil(cache: FindCache = sharedStore, now = Date.now()): Promise<string | null> {
  try {
    const until = await cache.getCached(SWITCH);
    const t = until ? Date.parse(until) : NaN;
    return Number.isFinite(t) && t > now ? new Date(t).toISOString() : null;
  } catch {
    return null;
  }
}

const readyId = async (cache: FindCache): Promise<string | null> => {
  const v = await cache.getCached(READY).catch(() => null);
  return v && /^bx_[A-Za-z0-9_-]+$/.test(v) ? v : null;
};

export async function warmState(cache: FindCache = sharedStore, now = Date.now()): Promise<WarmState> {
  const until = await warmUntil(cache, now);
  return { on: until !== null, until, ready: until !== null && (await readyId(cache)) !== null };
}

/** Makes sure one warm machine is ready while the switch is on. Never throws. */
export async function ensureWarm(machines: BoatMachines, limits: LimitStore = sharedLimitStore(), cache: FindCache = sharedStore, now = Date.now()): Promise<WarmState> {
  try {
    if ((await warmUntil(cache, now)) === null) return warmState(cache, now);
    if (!(await limits.claim("act:warm:making", 60).catch(() => false))) return warmState(cache, now);
    try {
      const have = await readyId(cache);
      if (have && (await machines.list()).some((m) => m.id === have && !["archived", "stopped", "error"].includes(m.state))) return warmState(cache, now);
      const t = Date.now();
      const id = await machines.start({ label: `act-warm-${now}`, idempotencyKey: `findland-act-warm-${now}`, ttlSeconds: WARM_MACHINE_SECONDS });
      try {
        await machines.writeFile(id, `${ACT_DIR}/act-remote.mjs`, actRemoteScript());
        const install = await machines.run(id, `cd ${ACT_DIR} && npm i playwright-core@1.65.2 --no-audit --no-fund --silent`, { timeoutSeconds: 60 });
        if (install.exitCode !== 0) throw new Error(`the browser driver did not install (exit ${install.exitCode})`);
        // A plain Chrome on an empty profile, opened now, so a run does not wait for a browser to start.
        const chrome = "$(command -v google-chrome-stable || command -v google-chrome || echo /opt/google/chrome/chrome)";
        await machines.runDetached(id, `DISPLAY=:0 ${chrome} --remote-debugging-port=${WARM_CDP_PORT} --user-data-dir=${ACT_DIR}/chrome-profile --no-first-run --no-default-browser-check --no-sandbox --window-position=0,0 --window-size=1920,1080 --start-maximized about:blank`);
        const up = await machines.run(id, `for i in $(seq 1 60); do curl -sf http://127.0.0.1:${WARM_CDP_PORT}/json/version >/dev/null && exit 0; sleep 0.25; done; exit 1`, { timeoutSeconds: 20 });
        if (up.exitCode !== 0) throw new Error("the browser on the warm machine did not open");
      } catch (e) {
        await machines.remove(id).catch(() => {});
        throw e;
      }
      await cache.setCached(READY, id, WARM_MACHINE_SECONDS);
      console.log(`[act] warm machine ready ${Date.now() - t}ms ok`);
    } finally {
      await limits.release("act:warm:making").catch(() => {});
    }
  } catch (e) {
    console.log(`[act] warm machine error ${(e as Error).message.split("\n")[0].slice(0, 200)}`);
  }
  return warmState(cache, now);
}

/** The warm machine for one run, or null. Each warm machine goes to one run only. */
export async function takeWarm(limits: LimitStore = sharedLimitStore(), cache: FindCache = sharedStore, now = Date.now()): Promise<string | null> {
  if ((await warmUntil(cache, now)) === null) return null;
  const id = await readyId(cache);
  if (!id) return null;
  if (!(await limits.claim(`act:warm:taken:${id}`, 86400).catch(() => false))) return null;
  await cache.setCached(READY, "", 1).catch(() => {});
  return id;
}

/** The stage switch. On: 30 minutes from now and a warm machine. Off: the warm machine is deleted. */
export async function setWarm(on: boolean, machines: BoatMachines, limits: LimitStore = sharedLimitStore(), cache: FindCache = sharedStore, now = Date.now()): Promise<WarmState> {
  if (!on) {
    const id = await readyId(cache);
    await cache.setCached(SWITCH, "off", 60);
    await cache.setCached(READY, "", 1).catch(() => {});
    if (id) await machines.remove(id).catch(() => {});
    return warmState(cache, now);
  }
  await cache.setCached(SWITCH, new Date(now + WARM_MINUTES * 60_000).toISOString(), WARM_MINUTES * 60);
  return ensureWarm(machines, limits, cache, now);
}

/** A run that takes a warm machine gets the whole lifetime of a run from that moment. */
export const extendForRun = (machines: BoatMachines, id: string) => machines.extend(id, MACHINE_SECONDS);
