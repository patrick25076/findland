import { z } from "zod";
import type { ActRemoteState } from "../../browser/boat/act-remote";
import { sharedStore } from "@/store/shared";

// What is kept of a booking run. No guest detail is in here: the name, email, phone and notes go from the
// tool call straight to the machine and are never written to our store or our log.

export const KEEP_SECONDS = 3 * 24 * 3600;

export const RunMetaSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  /** Which recipe, for the last good run of the stage. */
  key: z.string(),
  own: z.boolean(),
  doorId: z.string(),
  operator: z.string(),
  tour: z.string(),
  site: z.string(),
  date: z.string(),
  time: z.string().optional(),
  people: z.number(),
  pricePerPerson: z.number().optional(),
  /** Secrets of this run. Never returned by a tool and never logged. */
  kick: z.string(),
  confirmToken: z.string(),
  machineId: z.string().optional(),
  /** The run works in the owner's signed in browser (his session machine), which is never deleted by a run. */
  viaSession: z.boolean().optional(),
  /** What was asked in the chat, shown on the watch page: the tour in the caller's words and the note, with every email, phone and long number taken out. */
  words: z.string().max(400).optional(),
  /** Plain lines about what the browser really books, when the call was sent to the approved target. */
  note: z.string().max(600).optional(),
  started: z.boolean().default(false),
  cancelled: z.boolean().default(false),
  /** Set once, when the machine was deleted and the lock given back. */
  ended: z.boolean().default(false),
  failedToStart: z.string().optional(),
  credit: z.object({ charged: z.boolean(), creditsLeft: z.number().nullable(), note: z.string() }).optional(),
});
export type RunMeta = z.infer<typeof RunMetaSchema>;

const metaKey = (id: string) => `act:run:${id}`;
const remoteKey = (id: string) => `act:remote:${id}`;
const shotKey = (id: string, name: string) => `act:shot:${id}:${name}`;

export const RUN_ID = /^run_[a-f0-9]{24}(?:[a-f0-9]{8})?$/;
export const SHOT_NAME = /^(latest|review|confirmation|step-\d{1,2})$/;

const parse = (raw: unknown): unknown => {
  if (typeof raw !== "string") return raw ?? null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export async function getMeta(id: string): Promise<RunMeta | null> {
  if (!RUN_ID.test(id)) return null;
  const parsed = RunMetaSchema.safeParse(parse(await sharedStore.getCached(metaKey(id))));
  return parsed.success ? parsed.data : null;
}
export const saveMeta = (m: RunMeta) => sharedStore.setCached(metaKey(m.id), JSON.stringify(m), KEEP_SECONDS);

export async function getRemote(id: string): Promise<ActRemoteState | null> {
  const raw = parse(await sharedStore.getCached(remoteKey(id)));
  return raw && typeof raw === "object" && "status" in raw ? (raw as ActRemoteState) : null;
}
export const saveRemote = (id: string, s: ActRemoteState) => sharedStore.setCached(remoteKey(id), JSON.stringify(s), KEEP_SECONDS);

export async function getShot(id: string, name: string): Promise<Buffer | null> {
  if (!RUN_ID.test(id) || !SHOT_NAME.test(name)) return null;
  const raw = await sharedStore.getCached(shotKey(id, name));
  return raw ? Buffer.from(String(raw), "base64") : null;
}
/** Upstash takes 1 MB per call, so a bigger picture is not kept. */
export async function saveShot(id: string, name: string, data: Buffer): Promise<boolean> {
  if (data.length < 200 || data.length > 700_000) return false;
  await sharedStore.setCached(shotKey(id, name), data.toString("base64"), KEEP_SECONDS);
  return true;
}

const lastGoodKey = (key: string) => `act:last-good:${key}`;
export const getLastGood = async (key: string) => {
  const id = await sharedStore.getCached(lastGoodKey(key));
  return id && RUN_ID.test(String(id)) ? String(id) : null;
};
export const saveLastGood = (key: string, id: string) => sharedStore.setCached(lastGoodKey(key), id, 14 * 24 * 3600);

export const TERMINAL = new Set(["booked", "failed", "cancelled", "expired"]);
export type PublicStatus = "working" | "needs_your_yes" | "confirming" | "booked" | "handed_over" | "failed" | "cancelled" | "expired";

/** The one status a caller sees, from what we hold and what the machine last said. */
export function statusOf(meta: RunMeta, remote: ActRemoteState | null, now = Date.now()): PublicStatus {
  if (meta.failedToStart) return "failed";
  if (remote?.status === "booked") return "booked";
  if (remote?.pressed && remote.status !== "confirming") return "handed_over";
  if (meta.cancelled) return "cancelled";
  // The machine never said a word: its script did not start.
  if (!remote) return now - Date.parse(meta.createdAt) > 150_000 ? "failed" : "working";
  if ((remote.status === "needs_your_yes" || remote.status === "handed_over") && remote.yesBy && now > remote.yesBy + 5_000) return "expired";
  // The machine went quiet in the middle of the work: it is gone.
  if ((remote.status === "working" || remote.status === "confirming") && now - remote.updatedAt > 90_000) return remote.pressed ? "handed_over" : "failed";
  return remote.status;
}

/** True when a run needs its machine no longer: it ended, or it was handed over and the time for the human is up. */
export function isOver(meta: RunMeta, remote: ActRemoteState | null, now = Date.now()): boolean {
  const status = statusOf(meta, remote, now);
  if (TERMINAL.has(status)) return true;
  if (status !== "handed_over" || !remote) return false;
  return now > (remote.yesBy ?? remote.updatedAt + 600_000) + 5_000;
}
