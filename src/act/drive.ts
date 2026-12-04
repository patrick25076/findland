import { actRemoteScript, type ActJob, type ActRemoteState } from "../../browser/boat/act-remote";
import { getBoat, type BoatMachines } from "../../browser/boat/machines";
import { sharedLimitStore, type LimitStore } from "@/availability/limits";
import { chargeRunCredit } from "@/act/credit";
import { fakeActMachines } from "@/act/fake-machine";
import type { Target } from "@/act/recipes";
import { DRIVE_SECONDS, MACHINE_SECONDS, YES_SECONDS, guestStrings } from "@/act/rules";
import { TERMINAL, isOver, getMeta, getRemote, saveLastGood, saveMeta, saveRemote, saveShot, statusOf, type RunMeta } from "@/act/run";
import { SESSION_PROFILE, SESSION_SECONDS, useSession } from "@/act/session";
import { ACT_DIR, WARM_CDP_PORT, ensureWarm, extendForRun, takeWarm } from "@/act/warm";
import { whichElement } from "@/act/which";
import type { FindCache } from "@/find/fast-find";
import { sharedStore } from "@/store/shared";
import { withSearchStart } from "@/act/recipes";

// Our side of a booking run: start the machine, hand it the job, read what it did once a second, pass on a
// confirm or a cancel, and delete the machine at the end. The rules live in src/act/rules.ts and inside the machine.

const DIR = ACT_DIR;
export const LOCK_KEY = "act:lock";

export type Guest = { name: string; email?: string; phone?: string; hotel?: string; notes?: string };
export type RunValues = { date: string; dateWords: string; time: string; people: number };

/** The machines a run uses: boat with a key, a pretend one without, so the app runs when the network is down. */
export const actMachines = (): BoatMachines => (process.env.BOAT_API_KEY ? getBoat() : fakeActMachines());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// One atomic write, so two callers at the same moment cannot both pass.
const once = (key: string, limits: LimitStore = sharedLimitStore()) => limits.claim(key, 3 * 86400).catch(() => false);

/** Everything the browser may type. The guest's details are only in here, and this object is never stored. */
export function jobFor(meta: RunMeta, target: Target, guest: Guest, v: RunValues): ActJob {
  const contact = guest.phone?.trim() || guest.email?.trim() || "";
  const peopleWords = v.people === 1 ? "1 person" : `${v.people} people`;
  const notes = guest.notes?.trim() ? ` Note from the guest: ${guest.notes.trim()}` : "";
  const names = guest.name.trim().split(/\s+/);
  const at = v.time && !target.noTime ? ` at ${v.time}` : v.time ? `, wished start ${v.time}` : "";
  return {
    dir: DIR,
    recipe: target.recipe,
    hosts: target.hosts,
    confirmToken: meta.confirmToken,
    yesSeconds: YES_SECONDS,
    driveSeconds: DRIVE_SECONDS,
    typeDelayMs: 18,
    card: target.card ? true : undefined,
    cardFile: target.card ? process.env.ACT_CARD_FILE || undefined : undefined,
    values: {
      ...target.extra,
      operator: target.operator,
      tour: target.tour,
      date: v.date,
      dateWords: v.dateWords,
      time: v.time,
      people: String(v.people),
      peopleWords,
      guest_name: guest.name.trim(),
      guest_first: names[0],
      guest_last: names.slice(1).join(" ") || names[0],
      guest_hotel: guest.hotel?.trim() ?? "",
      guest_email: guest.email?.trim() ?? "",
      guest_phone: guest.phone?.trim() ?? "",
      guest_contact: contact,
      guest_notes: guest.notes?.trim() ?? "",
      guest_message:
        `Booking request sent by an AI assistant (Findland) on behalf of ${guest.name.trim()}, who checked and approved it. ` +
        `${target.tour}, ${v.date}${at}, ${peopleWords}.${notes}`,
    },
  };
}

/** Starts the machine and the browser for a run. Returns when the machine script is running. */
export async function startMachine(meta: RunMeta, job: ActJob, machines = actMachines(), limits: LimitStore = sharedLimitStore(), warm: FindCache = sharedStore): Promise<RunMeta> {
  const t = Date.now();
  let id: string | undefined;
  let fromWarm = false;
  const session = Boolean(meta.viaSession);
  try {
    // While the stage switch is on, a machine with the driver installed is waiting. A dead one is dropped and a new one is started.
    const ready = session ? null : await takeWarm(limits, warm).catch(() => null);
    if (ready) {
      try {
        await extendForRun(machines, ready);
        id = ready;
        fromWarm = true;
      } catch {
        await machines.remove(ready).catch(() => {});
      }
    }
    if (session) {
      // The owner's signed in browser. Its machine is never started or deleted by a run, and a run uses a tab of its own.
      id = await useSession(machines, meta.key.split("-")[0]);
      fromWarm = true;
      await machines.writeFile(id, `${DIR}/act-remote.mjs`, actRemoteScript());
      await machines.run(id, `cd ${DIR} && rm -f state.json state.tmp cmd.json *.jpg`, { timeoutSeconds: 10 });
    }
    if (!id) id = await machines.start({ label: `act-${meta.id}`, idempotencyKey: `findland-act-${meta.id}`, ttlSeconds: MACHINE_SECONDS });
    // The run may have been cancelled or given up while the machine was starting. Then nothing goes to the machine.
    const stopped = async (): Promise<RunMeta | null> => {
      const now = await getMeta(meta.id);
      return now && (now.cancelled || now.ended || now.failedToStart) ? now : null;
    };
    const early = await stopped();
    if (early) {
      if (!session) await machines.remove(id).catch(() => {});
      return { ...early, failedToStart: early.failedToStart ?? "Stopped before the browser started. Nothing was sent." };
    }
    meta = { ...((await getMeta(meta.id)) ?? meta), machineId: id, started: true };
    await saveMeta(meta);
    if (!fromWarm) {
      await machines.writeFile(id, `${DIR}/act-remote.mjs`, actRemoteScript());
      const install = await machines.run(id, `cd ${DIR} && npm i playwright-core@1.65.2 --no-audit --no-fund --silent`, { timeoutSeconds: 60 });
      if (install.exitCode !== 0) throw new Error(`the browser driver did not install (exit ${install.exitCode})`);
    }
    const late = await stopped();
    if (late) {
      if (!session) await machines.remove(id).catch(() => {});
      return { ...late, failedToStart: late.failedToStart ?? "Stopped before the browser started. Nothing was sent." };
    }
    // The job, with the guest's details, travels in stdin: boat keeps no stdin in its command history.
    // For a screen recording: the team sets this one-shot switch just before a run. It is read once and cleared.
    const recordFlag = process.env.NODE_ENV === "test" ? "" : String((await sharedStore.getCached("act:record").catch(() => "")) ?? "");
    if (recordFlag) {
      await sharedStore.setCached("act:record", "", 1).catch(() => {});
      job.record = true;
      if (recordFlag === "search" && job.card) job.recipe = withSearchStart(job.recipe, "husky sleigh ride Rovaniemi");
    }
    await machines.runDetached(id, `cd ${DIR} && node act-remote.mjs`, { stdin: JSON.stringify(fromWarm ? { ...job, cdpPort: WARM_CDP_PORT, ...(session ? { ownTab: true, profileDir: SESSION_PROFILE } : {}) } : job) });
    console.log(`[act] start ${meta.id} ${Date.now() - t}ms ok${fromWarm ? " warm" : ""}`);
    return meta;
  } catch (e) {
    console.log(`[act] start ${meta.id} ${Date.now() - t}ms error ${(e as Error).message.split("\n")[0].slice(0, 200)}`);
    meta = { ...meta, machineId: id, failedToStart: "The cloud browser did not start. Nothing was sent. Try again in a minute." };
    await saveMeta(meta);
    await finish(meta, machines, limits);
    return meta;
  }
}

/** The newest picture the machine took (it takes about four a second), straight from the machine and not through the store. */
export async function latestFrame(meta: RunMeta, machines: BoatMachines = actMachines()): Promise<Buffer | null> {
  if (!meta.machineId || meta.ended) return null;
  const data = await machines.download(meta.machineId, `${DIR}/latest.jpg`).catch(() => null);
  return data && data.length > 200 ? data : null;
}

async function keepShot(meta: RunMeta, name: string, machines: BoatMachines, always = false): Promise<void> {
  if (!meta.machineId) return;
  if (!always && !(await once(`act:has:${meta.id}:${name}`))) return;
  const data = await machines.download(meta.machineId, `${DIR}/${name}.jpg`).catch(() => null);
  if (data) await saveShot(meta.id, name, data).catch(() => false);
}

/** Reads the machine once: what it did, the newest picture, and a question about a page that differs. */
export async function tick(meta: RunMeta, machines = actMachines(), guest: string[] = []): Promise<ActRemoteState | null> {
  if (!meta.machineId || meta.ended) return getRemote(meta.id);
  const out = await machines.run(meta.machineId, `cat ${DIR}/state.json 2>/dev/null`, { timeoutSeconds: 10 }).catch(() => null);
  let remote: ActRemoteState | null = null;
  try {
    remote = out?.stdout ? (JSON.parse(out.stdout) as ActRemoteState) : null;
  } catch {
    remote = null;
  }
  if (!remote || typeof remote.status !== "string") return getRemote(meta.id);
  // Belt and braces for rule e: the machine already took the guest's details out of every line.
  if (guest.length) {
    const clean = (text: string) => guest.reduce((t, g) => t.split(g).join("[guest detail]"), text);
    remote.steps = remote.steps.map((s) => ({ ...s, text: clean(s.text) }));
    if (remote.reason) remote.reason = clean(remote.reason);
  }
  await saveRemote(meta.id, remote);
  const wanted: Promise<void>[] = [keepShot(meta, "latest", machines, true)];
  for (const s of remote.steps) if (s.shot) wanted.push(keepShot(meta, s.shot, machines));
  if (remote.summary) wanted.push(keepShot(meta, "review", machines));
  if (remote.confirmation) wanted.push(keepShot(meta, "confirmation", machines));
  await Promise.all(wanted);

  if (remote.ask && (await once(`act:asked:${meta.id}:${remote.ask.id}`))) {
    const pick = await whichElement(remote.ask).catch(() => null);
    await machines.writeFile(meta.machineId, `${DIR}/cmd.json`, JSON.stringify({ do: "answer", id: remote.ask.id, pick })).catch(() => {});
  }
  return remote;
}

/** Reads the machine every second until the run leaves the given statuses, or the time is up. */
export async function watch(id: string, whileIn: string[], maxMs: number, machines = actMachines(), guest: string[] = [], limits: LimitStore = sharedLimitStore()): Promise<void> {
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    const meta = await getMeta(id);
    if (!meta || meta.ended) return;
    const t = Date.now();
    const remote = await tick(meta, machines, guest);
    const status = statusOf(meta, remote);
    if (isOver(meta, remote)) return void (await finish(meta, machines, limits));
    if (remote && !whileIn.includes(status)) {
      if (status === "needs_your_yes") await saveLastGood(meta.key, meta.id).catch(() => {});
      return;
    }
    await sleep(Math.max(150, 1000 - (Date.now() - t)));
  }
}

/** The whole first half of a run: start, then watch until the browser stopped on the last page or gave up. */
export async function driveToTheStop(meta: RunMeta, target: Target, guest: Guest, values: RunValues, machines = actMachines(), limits: LimitStore = sharedLimitStore(), warm: FindCache = sharedStore): Promise<void> {
  const started = await startMachine(meta, jobFor(meta, target, guest, values), machines, limits, warm);
  if (started.failedToStart) return;
  // The next warm machine is prepared while this run works, so a second run starts fast too (only while the stage switch is on).
  const next = ensureWarm(machines, limits, warm);
  await watch(meta.id, ["working"], (DRIVE_SECONDS + 20) * 1000, machines, guestStrings(guest), limits);
  await next;
}

export async function sendCmd(meta: RunMeta, cmd: { do: "confirm"; token: string; acceptNoFreeCancellation: boolean } | { do: "cancel" }, machines = actMachines()): Promise<void> {
  if (!meta.machineId) throw new Error("this run has no machine");
  await machines.writeFile(meta.machineId, `${DIR}/cmd.json`, JSON.stringify(cmd));
}

/** The end of a run, once: the credit for a booking, the machine deleted, the lock given back. */
export async function finish(meta: RunMeta, machines = actMachines(), limits: LimitStore = sharedLimitStore()): Promise<void> {
  if (!(await once(`act:ended:${meta.id}`, limits))) return;
  const remote = await getRemote(meta.id);
  let next: RunMeta = { ...((await getMeta(meta.id)) ?? meta), ended: true };
  if (remote?.status === "booked") {
    await saveLastGood(meta.key, meta.id).catch(() => {});
    next = { ...next, credit: await chargeRunCredit(meta.id) };
  }
  await saveMeta(next);
  if (meta.machineId && meta.viaSession) {
    // His browser stays: only its lifetime is set back to the session's.
    await machines.extend(meta.machineId, SESSION_SECONDS).catch(() => {});
  } else if (meta.machineId) {
    await machines.remove(meta.machineId).catch((err: Error) => console.log(`[act] MACHINE LEFT RUNNING ${meta.machineId}: ${err.message.split("\n")[0]}`));
  }
  await limits.release(LOCK_KEY).catch(() => {});
  console.log(`[act] end ${meta.id} ${remote?.status ?? "no state"}`);
}

/** A fresh address of the machine's desktop for the watch page, or null when the machine is gone. */
export async function liveUrlFor(meta: RunMeta, machines = actMachines()): Promise<string | null> {
  if (!meta.machineId || meta.ended) return null;
  return machines.liveUrl(meta.machineId).catch(() => null);
}
