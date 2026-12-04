import { teamCredits } from "@/act/credit";
import { liveUrlFor } from "@/act/drive";
import { getLastGood, getMeta } from "@/act/run";
import { getBookingRun } from "@/act/tool";
import { stageRefusal } from "@/safety/stage-key";

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

// What the watch page shows: the run as get_booking_run gives it (no guest detail in it) and the credits left
// in the team's CREEM wallet. Whoever holds the run id can watch. The address of the live browser, where one
// can click and type, goes only to the team: it needs the stage key.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const team = stageRefusal(req) === null;
  let id = q.get("id") ?? "";
  // "last" shows the last run that reached the stop, for the stage when a live run fails.
  if (id === "last") {
    // The last run that reached the stop. With no key: the GetYourGuide runs first, then the demo farm.
    const keys = q.get("key") ? [q.get("key") as string] : ["getyourguide-husky", "getyourguide-arktikum", "demo-husky-farm"];
    id = "";
    for (const key of keys) {
      id = (await getLastGood(key)) ?? "";
      if (id) break;
    }
  }
  const meta = await getMeta(id);
  // sec1 (review 2, B1 and B2): a run on a real site is for the team. Without the stage key "last" finds nothing,
  // and the confirmation number, the cancel link and the credits are left out. Our own demo farm stays open.
  const real = Boolean(meta && !meta.own);
  if (real && !team && q.get("id") === "last") return Response.json({ error: "No booking run with this runId. Runs are kept for 3 days." }, { status: 404, headers: HEADERS });
  const run = await getBookingRun({ runId: id });
  if ("error" in run) return Response.json(run, { status: 404, headers: HEADERS });
  if (real && !team && run.confirmation) {
    run.confirmation = { ...run.confirmation, confirmationNumber: null, noNumber: "Shown to the team only.", howToCancel: { ...run.confirmation.howToCancel, cancelUrl: null } };
  }
  const live = ["working", "needs_your_yes", "confirming", "handed_over"].includes(run.status);
  const liveMeta = team && live && q.get("live") === "1" ? meta : null;
  const wantCredits = q.get("credits") === "1" && (team || !real);
  const [liveUrl, credits] = await Promise.all([liveMeta ? liveUrlFor(liveMeta) : null, wantCredits ? teamCredits() : undefined]);
  return Response.json({ run, liveUrl, credits }, { headers: HEADERS });
}
