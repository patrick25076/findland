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
  let id = q.get("id") ?? "";
  // "last" shows the last run that reached the stop, for the stage when a live run fails.
  if (id === "last") id = (await getLastGood(q.get("key") ?? "demo-husky-farm")) ?? "";
  const run = await getBookingRun({ runId: id });
  if ("error" in run) return Response.json(run, { status: 404, headers: HEADERS });
  const live = ["working", "needs_your_yes", "confirming", "handed_over"].includes(run.status);
  const team = stageRefusal(req) === null;
  const meta = team && live && q.get("live") === "1" ? await getMeta(id) : null;
  const [liveUrl, credits] = await Promise.all([meta ? liveUrlFor(meta) : null, q.get("credits") === "1" ? teamCredits() : undefined]);
  return Response.json({ run, liveUrl, credits }, { headers: HEADERS });
}
