import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { fillFormOnBoat } from "../../../browser/boat/driver";
import { DEMO_FORM_DOOR_ID } from "@/owner-channel/form/demo-form-door";
import { getServices } from "@/services";
import { sharedStore } from "@/store/shared";

const KEEP_SECONDS = 6 * 3600;
// Time for the people watching /live to connect to the machine's desktop before the typing starts.
const WAIT_FOR_VIEWER_MS = 3_000;

export const FILE_KINDS = ["before", "after", "video"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const BoatFillStateSchema = z.object({
  bookingId: z.string(),
  status: z.enum(["starting", "running", "done", "needs_human", "error"]),
  startedAt: z.string(),
  // The machine's desktop, watchable for as long as the fill runs. Removed when the machine is deleted.
  liveUrl: z.string().optional(),
  ms: z.number().optional(),
  reason: z.string().optional(),
  finalUrl: z.string().optional(),
  files: z.array(z.enum(FILE_KINDS)).default([]),
});
export type BoatFillState = z.infer<typeof BoatFillStateSchema>;

const stateKey = (bookingId: string) => `form-fill:${bookingId}`;
const fileKey = (bookingId: string, kind: FileKind) => `form-fill-file:${bookingId}:${kind}`;

export async function getBoatFill(bookingId: string): Promise<BoatFillState | null> {
  const raw: unknown = await sharedStore.getCached(stateKey(bookingId));
  if (!raw) return null;
  try {
    const parsed = BoatFillStateSchema.safeParse(typeof raw === "string" ? JSON.parse(raw) : raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function getBoatFillFile(bookingId: string, kind: FileKind): Promise<Buffer | null> {
  const raw = await sharedStore.getCached(fileKey(bookingId, kind));
  return raw ? Buffer.from(String(raw), "base64") : null;
}

const save = (s: BoatFillState) => sharedStore.setCached(stateKey(s.bookingId), JSON.stringify(s), KEEP_SECONDS);

/** Whether this booking may be filled into the demo form now. Claims it, so a second call answers "already". */
export async function claimBoatFill(bookingId: string): Promise<"ok" | "not_found" | "not_allowed" | "already"> {
  const booking = await getServices().store.getBooking(bookingId);
  if (!booking) return "not_found";
  // The browser only ever opens our own demo form: for the demo form door, and for a request that demo mode redirected.
  const ours = booking.doorId === DEMO_FORM_DOOR_ID || booking.demoMode === true;
  if (!ours || !["requested", "sent_to_owner"].includes(booking.status)) return "not_allowed";
  if (await sharedStore.seen(stateKey(bookingId))) return "already";
  await sharedStore.markSeen(stateKey(bookingId));
  await save({ bookingId, status: "starting", startedAt: new Date().toISOString(), files: [] });
  return "ok";
}

/** Fills our demo form on a boat machine with the booking's values and keeps the proof for /live. */
export async function runBoatFill(bookingId: string): Promise<BoatFillState> {
  const { store } = getServices();
  const booking = await store.getBooking(bookingId);
  let state: BoatFillState = { bookingId, status: "starting", startedAt: new Date().toISOString(), files: [] };
  if (!booking || (booking.doorId !== DEMO_FORM_DOOR_ID && booking.demoMode !== true)) {
    state = { ...state, status: "error", reason: "not a booking of the demo form door" };
    await save(state);
    return state;
  }
  const log = (kind: "owner" | "error", text: string) => store.log({ kind, doorId: booking.doorId, bookingId, text });
  await log("owner", booking.demoMode
      ? "Demo mode: a browser on a boat cloud machine is opening the Findland demo form, not the business's own form"
      : "A browser on a boat cloud machine is opening the business's web form");

  const outcome = await fillFormOnBoat({
    booking,
    outDir: path.join(tmpdir(), "findland-form", bookingId),
    waitForViewerMs: WAIT_FOR_VIEWER_MS,
    onLive: (liveUrl) => {
      state = { ...state, status: "running", liveUrl };
      void save(state).catch(() => {});
    },
  });

  const files: FileKind[] = [];
  for (const kind of FILE_KINDS) {
    const local = outcome.files[kind];
    if (!local) continue;
    try {
      const data = await readFile(local);
      // Upstash takes 1 MB per call. A longer recording is not kept.
      if (data.length > 700_000) continue;
      await sharedStore.setCached(fileKey(bookingId, kind), data.toString("base64"), KEEP_SECONDS);
      files.push(kind);
    } catch (e) {
      console.log(`[form] keep ${kind} ${bookingId} error ${(e as Error).message}`);
    }
  }

  state = {
    bookingId,
    status: outcome.status,
    startedAt: state.startedAt,
    ms: outcome.ms,
    reason: outcome.reason,
    finalUrl: outcome.finalUrl,
    files,
  };
  await save(state);
  const seconds = (outcome.ms / 1000).toFixed(1);
  if (outcome.status === "done") {
    await log("owner", booking.demoMode
        ? `Demo mode: the browser filled and sent the Findland demo form in ${seconds} s. The Findland team has the request, the business does not`
        : `The browser filled and sent the web form in ${seconds} s. The business has the request`);
  } else {
    await log(
      "error",
      `The browser stopped (${outcome.reason ?? outcome.status}). ${outcome.submitted ? "The form was sent" : "Nothing was sent"}. The owner's confirm page is used instead`,
    );
  }
  return state;
}
