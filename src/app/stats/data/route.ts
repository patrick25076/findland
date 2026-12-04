// findland.app/stats/data: today's counts as JSON, read by /stats and the strip on /live every 15 seconds.
import { connection } from "next/server";
import { readUsage } from "@/stats/usage";
import { statsView } from "@/stats/words";

export async function GET() {
  await connection();
  try {
    const usage = await readUsage();
    return Response.json({ ok: true, ...statsView(usage), usage }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.log(`usage read error ${(e as Error).message}`);
    return Response.json({ ok: false, error: "The counters could not be read just now." }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
