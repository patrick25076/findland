import { teamCredits } from "@/act/credit";
import { liveUrlFor } from "@/act/drive";
import { getLastGood, getMeta } from "@/act/run";
import { getBookingRun } from "@/act/tool";

// What the watch page shows: the run as get_booking_run gives it, a fresh address of the live browser while
// the machine is up, and the credits left in the team's CREEM wallet. Whoever holds the run id can watch.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  let id = q.get("id") ?? "";
  // "last" shows the last run that reached the stop, for the stage when a live run fails.
  if (id === "last") id = (await getLastGood(q.get("key") ?? "demo-husky-farm")) ?? "";
  const run = await getBookingRun({ runId: id });
  if ("error" in run) return Response.json(run, { status: 404, headers: { "cache-control": "no-store" } });
  const live = ["working", "needs_your_yes", "confirming", "handed_over"].includes(run.status);
  const meta = live && q.get("live") === "1" ? await getMeta(id) : null;
  const [liveUrl, credits] = await Promise.all([meta ? liveUrlFor(meta) : null, q.get("credits") === "1" ? teamCredits() : undefined]);
  return Response.json({ run, liveUrl, credits }, { headers: { "cache-control": "no-store" } });
}
