import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Booking } from "@/contracts/booking";
import { HUSKY_URL } from "@/demo-husky/farm";
import { getBoat, type BoatMachines } from "./machines";

// The only places this driver ever opens. Our own demo businesses, never a real one.
const ALLOWED_HOST = "findland.app";
export const DEMO_FORM_URL = "https://findland.app/demo-business/contact";
const ALLOWED_FORMS = [DEMO_FORM_URL, HUSKY_URL];

const REMOTE_DIR = "/home/user/fill";
// Started from the repo root, like the other services (see prove.ts).
const REMOTE_SCRIPT = path.join(process.cwd(), "browser/boat/remote-fill.mjs");

export const FORM_KEYS = ["name", "service", "date", "time", "party_size", "message"] as const;
export type FormValues = Record<(typeof FORM_KEYS)[number], string>;

// Every value typed into the form comes from here, from the booking. Never from a model.
export function formValues(booking: Booking, appUrl = process.env.APP_URL ?? "https://findland.app"): FormValues {
  const r = booking.request;
  const date = r.when.slice(0, 10);
  const time = r.when.slice(11, 16);
  const people = r.partySize === 1 ? "1 person" : `${r.partySize} people`;
  return {
    name: r.guestName,
    service: r.what,
    date,
    time,
    party_size: String(r.partySize),
    message:
      `Sent by an AI assistant (Findland) on behalf of ${r.guestName}. ` +
      `Request: ${r.what}, ${date} at ${time}, ${people}. ` +
      `Answer yes, no or another time here: ${appUrl.replace(/\/+$/, "")}/r/${booking.id}`,
  };
}

const RemoteOutcomeSchema = z.object({
  status: z.enum(["done", "needs_human", "error"]),
  submitted: z.boolean(),
  reason: z.string().optional(),
  finalUrl: z.string().optional(),
  receivedText: z.string().optional(),
  planner: z.string().optional(),
});

export type BoatFillOutcome = z.infer<typeof RemoteOutcomeSchema> & {
  bookingId: string;
  ms: number;
  machineId?: string;
  // Local paths of the proof. The video is an MP4 of the machine's whole desktop.
  files: { before?: string; after?: string; video?: string };
};

type FillInput = {
  booking: Booking;
  outDir: string;
  url?: string;
  machines?: BoatMachines;
  // Called as soon as the machine's desktop can be watched, before anything is typed.
  onLive?: (liveUrl: string) => void;
  // Pause between onLive and the first keystroke, so a viewer has time to connect.
  waitForViewerMs?: number;
};

// A booking whose form was submitted is never sent again by this process.
const submitted = new Map<string, BoatFillOutcome>();

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

/** Fills our demo form on a fresh boat machine with the booking's values, submits once, deletes the machine. */
export async function fillFormOnBoat(input: FillInput): Promise<BoatFillOutcome> {
  const { booking, outDir, url = DEMO_FORM_URL, machines = getBoat(), onLive, waitForViewerMs = 0 } = input;
  const t0 = Date.now();
  const done = submitted.get(booking.id);
  if (done) return done;

  const out: BoatFillOutcome = { bookingId: booking.id, status: "error", submitted: false, ms: 0, files: {} };
  const end = (extra: Partial<BoatFillOutcome>) => ({ ...out, ...extra, ms: Date.now() - t0 });
  if (hostOf(url) !== ALLOWED_HOST || !ALLOWED_FORMS.includes(url)) return end({ status: "needs_human", reason: "host not on the allowlist" });
  const values = formValues(booking);
  if (!/AI assistant/.test(values.message)) return end({ reason: "the message must say an AI assistant sent it" });

  let id: string | undefined;
  try {
    id = out.machineId = await machines.start({ label: booking.id, idempotencyKey: `findland-form-${booking.id}` });
    const [liveUrl] = await Promise.all([
      machines.liveUrl(id),
      machines
        .writeFile(id, `${REMOTE_DIR}/remote-fill.mjs`, await readFile(REMOTE_SCRIPT, "utf8"))
        .then(() => machines.run(id!, `cd ${REMOTE_DIR} && npm i playwright-core@1.65.2 --no-audit --no-fund --silent`, { timeoutSeconds: 60 })),
    ]);
    onLive?.(liveUrl);
    if (waitForViewerMs > 0) await new Promise((r) => setTimeout(r, waitForViewerMs));

    const job = { url, allowedHost: ALLOWED_HOST, values, outDir: `${REMOTE_DIR}/out`, typeDelayMs: 12 };
    const run = await machines.run(
      id,
      `cd ${REMOTE_DIR} && ascii-record-desktop start ${REMOTE_DIR}/video.mp4 >/dev/null 2>&1; node remote-fill.mjs; ascii-record-desktop stop >/dev/null 2>&1`,
      { stdin: JSON.stringify(job), timeoutSeconds: 90 },
    );
    const lastLine = run.stdout.trim().split("\n").pop() ?? "";
    const parsed = RemoteOutcomeSchema.safeParse(JSON.parse(lastLine || "null"));
    if (!parsed.success) return end({ reason: `the machine gave no result (exit ${run.exitCode})` });
    Object.assign(out, parsed.data);

    await mkdir(outDir, { recursive: true });
    const fetchFile = async (kind: "before" | "after" | "video", remote: string) => {
      const local = path.join(outDir, path.basename(remote));
      await writeFile(local, await machines.download(id!, remote));
      out.files[kind] = local;
    };
    const wanted: Promise<void>[] = [fetchFile("video", `${REMOTE_DIR}/video.mp4`)];
    if (out.submitted) wanted.push(fetchFile("before", `${REMOTE_DIR}/out/before.png`), fetchFile("after", `${REMOTE_DIR}/out/after.png`));
    await Promise.all(wanted.map((p) => p.catch(() => {})));
    return end({});
  } catch (err) {
    return end({ reason: (err as Error).message.split("\n")[0] });
  } finally {
    if (out.submitted) submitted.set(booking.id, { ...out, ms: Date.now() - t0 });
    if (id) await machines.remove(id).catch((err: Error) => console.log(`[boat] MACHINE LEFT RUNNING ${id}: ${err.message}`));
  }
}
