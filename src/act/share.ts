import { randomBytes, timingSafeEqual } from "node:crypto";
import { sharedLimitStore } from "@/availability/limits";
import { getMeta, getRemote, getShot } from "@/act/run";
import { sharedStore } from "@/store/shared";
import { viewOf } from "@/act/tool";

// THE SHARE VIEW: one long random address that shows the masked picture of the run and its step log, read only, to
// whoever holds it, for 10 minutes. No stage key is needed to open it. It carries no way to click or type (it is a
// picture, never the live desktop), no guest email or phone, no card, no confirmation number and no cancel link.
// One share at a time: a new one ends the old one.
export const SHARE_KEY = "act:share";
export const SHARE_SECONDS = 600;
const SHARE_TOKEN = /^[a-f0-9]{48}$/;

type Share = { token: string; until: number };

const read = async (): Promise<Share | null> => {
  try {
    const raw = await sharedStore.getCached(SHARE_KEY);
    const v = raw ? (JSON.parse(String(raw)) as Share) : null;
    return v && SHARE_TOKEN.test(v.token) && v.until > Date.now() ? v : null;
  } catch {
    return null;
  }
};

export async function startShare(now = Date.now()): Promise<{ token: string; until: number }> {
  const share = { token: randomBytes(24).toString("hex"), until: now + SHARE_SECONDS * 1000 };
  await sharedStore.setCached(SHARE_KEY, JSON.stringify(share), SHARE_SECONDS + 30);
  return share;
}

export const stopShare = () => sharedStore.setCached(SHARE_KEY, "", 1);
export const currentShare = read;

/** Is this address the live share? Compared in constant time. */
export async function shareOk(token: string): Promise<Share | null> {
  if (!SHARE_TOKEN.test(token)) return null;
  const s = await read();
  if (!s) return null;
  const a = Buffer.from(s.token);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b) ? s : null;
}

/** The run the share shows: the one running now, else the last one started. */
export const shownRunIdFor = () => shownRunId();
async function shownRunId(): Promise<string | null> {
  const now = await sharedLimitStore().getCached("act:current").catch(() => null);
  return now ? String(now) : null;
}

/** What the share page gets. Nothing that identifies the guest, nothing that books or cancels. */
export async function shareState(share: Share) {
  const id = await shownRunId();
  const meta = id ? await getMeta(id) : null;
  if (!meta) return { endsAt: share.until, serverNow: Date.now(), run: null };
  const remote = await getRemote(meta.id);
  const view = viewOf(meta, remote);
  return {
    endsAt: share.until,
    serverNow: Date.now(),
    run: {
      status: view.status,
      business: view.business,
      tour: view.tour,
      date: view.date,
      people: view.people,
      site: view.site,
      startedAt: view.startedAt,
      words: view.words,
      machineNow: view.machineNow,
      shotAt: view.shotAt,
      reason: view.reason,
      steps: view.steps.map((s) => ({ atSecond: s.atSecond, text: s.text })),
      total: view.needsYourYes?.totalOnPage ?? null,
      payNow: view.needsYourYes?.payNow.text ?? null,
      secondsLeft: view.needsYourYes?.secondsLeft ?? null,
    },
  };
}

export async function sharePicture(): Promise<Buffer | null> {
  const id = await shownRunId();
  return id ? getShot(id, "latest") : null;
}

