import { actRemoteScript } from "../../browser/boat/act-remote";
import type { BoatMachines } from "../../browser/boat/machines";
import { ACT_DIR, WARM_CDP_PORT } from "@/act/warm";
import type { FindCache } from "@/find/fast-find";
import { sharedStore } from "@/store/shared";

// THE SIGNED IN SESSION (team only, behind the stage key). One boat machine with a normal, visible desktop
// Chrome that the owner opens in a remote view and signs in to by hand, for example on a marketplace with an
// account he made for this. We never see or store the password: no script of ours reads or types into that
// Chrome while he uses it, and nothing in this file takes a picture of it. The Chrome profile lives on the
// machine's disk. A stop saves the disk (kept at least 14 days) and a resume brings the same profile back, so
// he stays signed in as far as the site lets a session last. Delete removes the machine and the disk for good.
//
// Not a hidden browser: a plain Chrome with the same flags as every other run. No stealth of any kind.

export const SESSION_KEY = "act:session";
export const SESSION_PROFILE = "/home/user/session-profile";
/** The machine stops by itself after this and the disk is saved. */
export const SESSION_HOURS = 3;
const TTL = SESSION_HOURS * 3600;
export const SESSION_SECONDS = TTL;

export type Site = { key: string; name: string; startUrl: string; note: string };

/** The sites a session may be opened for. The owner names them;. */
export const SESSION_SITES: Site[] = [
  { key: "getyourguide", name: "GetYourGuide", startUrl: "https://www.getyourguide.com/", note: "Make a NEW account for this, not your main one." },
];

type Saved = { machineId: string; site: string; startUrl: string; createdAt: string; stopped: boolean };

/** The address the owner typed, or the named site's. Only https, no password in the address. */
export function startAddress(siteKey: string, typed?: string): { site: Site; url: string } {
  const named = SESSION_SITES.find((s) => s.key === siteKey);
  const raw = (typed ?? "").trim();
  if (!raw) {
    if (!named) throw new Error("Pick a site or type an address.");
    return { site: named, url: named.startUrl };
  }
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new Error("That is not an address.");
  }
  if (u.protocol !== "https:" || u.username || u.password) throw new Error("Only an https address without a name and password in it.");
  return { site: { key: "custom", name: u.hostname.replace(/^www\./, ""), startUrl: u.toString(), note: "Use an account made for this, not your main one." }, url: u.toString() };
}
export type SessionView = {
  site: string | null;
  siteName: string | null;
  state: "none" | "running" | "stopped";
  createdAt: string | null;
  autoStopsAfterHours: number;
  liveUrl: string | null;
};

const read = async (cache: FindCache): Promise<Saved | null> => {
  try {
    const raw = await cache.getCached(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
};
// Kept for 14 days, as long as boat keeps the disk of a stopped machine.
const write = (cache: FindCache, v: Saved | null) => cache.setCached(SESSION_KEY, v ? JSON.stringify(v) : "", v ? 14 * 86400 : 1);

const startChrome = async (machines: BoatMachines, id: string, url: string) => {
  // Already open (the window was only closed in the viewer)? Then there is nothing to start.
  const open = await machines.run(id, `curl -sf http://127.0.0.1:${WARM_CDP_PORT}/json/version >/dev/null`, { timeoutSeconds: 10 }).catch(() => null);
  if (open && open.exitCode === 0) return;
  const chrome = "$(command -v google-chrome-stable || command -v google-chrome || echo /opt/google/chrome/chrome)";
  await machines.runDetached(
    id,
    `DISPLAY=:0 ${chrome} --remote-debugging-port=${WARM_CDP_PORT} --user-data-dir=${SESSION_PROFILE} --no-first-run --no-default-browser-check --no-sandbox --window-position=0,0 --window-size=1920,1080 --start-maximized ${url}`,
  );
  const up = await machines.run(id, `for i in $(seq 1 60); do curl -sf http://127.0.0.1:${WARM_CDP_PORT}/json/version >/dev/null && exit 0; sleep 0.25; done; exit 1`, { timeoutSeconds: 20 });
  if (up.exitCode !== 0) throw new Error("the browser on the session machine did not open");
};

export async function sessionView(machines: BoatMachines, cache: FindCache = sharedStore, withLive = false): Promise<SessionView> {
  const saved = await read(cache);
  const none: SessionView = { site: null, siteName: null, state: "none", createdAt: null, autoStopsAfterHours: SESSION_HOURS, liveUrl: null };
  if (!saved) return none;
  const real = await machines.stateOf(saved.machineId);
  if (real === "gone") {
    await write(cache, null);
    return none;
  }
  const state = real === "ready" ? "running" : "stopped";
  if ((state === "stopped") !== saved.stopped) await write(cache, { ...saved, stopped: state === "stopped" });
  const site = SESSION_SITES.find((s) => s.key === saved.site);
  return {
    site: saved.site,
    siteName: site?.name ?? saved.site,
    state,
    createdAt: saved.createdAt,
    autoStopsAfterHours: SESSION_HOURS,
    liveUrl: withLive && state === "running" ? await machines.liveUrl(saved.machineId).catch(() => null) : null,
  };
}

/** A new session machine with a visible Chrome on the site's start page. Only one session exists at a time. */
export async function startSession(machines: BoatMachines, siteKey: string, cache: FindCache = sharedStore, typed?: string): Promise<SessionView> {
  const { site, url } = startAddress(siteKey, typed);
  const have = await read(cache);
  if (have && (await machines.stateOf(have.machineId)) !== "gone") throw new Error("A session already exists. Open it, or delete it first.");
  const id = await machines.start({ label: `act-session-${site.key}`, idempotencyKey: `findland-session-${site.key}-${Date.now()}`, ttlSeconds: TTL });
  try {
    // The run script goes in now, so a later run can join this same Chrome without installing anything.
    await machines.writeFile(id, `${ACT_DIR}/act-remote.mjs`, actRemoteScript());
    const install = await machines.run(id, `cd ${ACT_DIR} && npm i playwright-core@1.65.2 --no-audit --no-fund --silent`, { timeoutSeconds: 60 });
    if (install.exitCode !== 0) throw new Error("the browser driver did not install");
    await startChrome(machines, id, url);
  } catch (e) {
    await machines.remove(id).catch(() => {});
    throw e;
  }
  await write(cache, { machineId: id, site: site.key === "custom" ? site.name : site.key, startUrl: url, createdAt: new Date().toISOString(), stopped: false });
  return sessionView(machines, cache, true);
}

/** Saves the disk and stops the machine: costs nothing, keeps the profile and the sign in cookies on the disk. */
export async function stopSession(machines: BoatMachines, cache: FindCache = sharedStore): Promise<SessionView> {
  const saved = await read(cache);
  if (!saved) return sessionView(machines, cache);
  await machines.stop(saved.machineId);
  await write(cache, { ...saved, stopped: true });
  return sessionView(machines, cache);
}

/** Brings the machine back with the same disk and opens Chrome on the same profile. */
export async function resumeSession(machines: BoatMachines, cache: FindCache = sharedStore): Promise<SessionView> {
  const saved = await read(cache);
  if (!saved) throw new Error("There is no session to open. Start one.");
  if ((await machines.stateOf(saved.machineId)) !== "ready") await machines.resume(saved.machineId, TTL);
  await startChrome(machines, saved.machineId, saved.startUrl ?? "about:blank").catch(() => {});
  await write(cache, { ...saved, stopped: false });
  return sessionView(machines, cache, true);
}

/** Sign out for good: the machine and its disk, with the profile and every cookie in it, are deleted. */
export async function deleteSession(machines: BoatMachines, cache: FindCache = sharedStore): Promise<SessionView> {
  const saved = await read(cache);
  if (saved) await machines.remove(saved.machineId);
  await write(cache, null);
  return sessionView(machines, cache);
}

/** The owner's session machine for a run: brought back if it was stopped, Chrome up, the run script fresh. Never a new machine. */
export async function takeSession(machines: BoatMachines, siteKey: string, cache: FindCache = sharedStore): Promise<string> {
  const saved = await read(cache);
  if (!saved || saved.site !== siteKey) throw new Error("No signed in browser for this site is open. The owner starts one at /live/session and signs in first.");
  const state = await machines.stateOf(saved.machineId);
  if (state === "gone") throw new Error("The signed in browser is gone. The owner starts a new one at /live/session.");
  if (state !== "ready") await machines.resume(saved.machineId, TTL);
  // The newest run script goes onto the machine at every run, so a change shipped to the app is the one that runs.
  await machines.writeFile(saved.machineId, `${ACT_DIR}/act-remote.mjs`, actRemoteScript());
  await startChrome(machines, saved.machineId, saved.startUrl ?? "about:blank");
  await machines.extend(saved.machineId, TTL);
  await write(cache, { ...saved, stopped: false });
  return saved.machineId;
}
