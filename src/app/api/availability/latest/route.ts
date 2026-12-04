import { getLatest } from "@/availability/browser-check";
import { checksToday } from "@/availability/limits";
import { sharedLimitStore } from "@/availability/limits";

// For /live: the newest browser check, without the address of the machine's desktop.
export async function GET() {
  const latest = await getLatest(sharedLimitStore());
  return Response.json(
    { latest: latest ? { ...latest, liveUrl: undefined } : null, checksToday: await checksToday(sharedLimitStore()) },
    { headers: { "cache-control": "no-store" } },
  );
}
