import { getLatest } from "@/availability/browser-check";
import { checksToday } from "@/availability/limits";
import { sharedStore } from "@/store/shared";

// For /live: the newest browser check, without the address of the machine's desktop.
export async function GET() {
  const latest = await getLatest(sharedStore);
  return Response.json(
    { latest: latest ? { ...latest, liveUrl: undefined } : null, checksToday: await checksToday(sharedStore) },
    { headers: { "cache-control": "no-store" } },
  );
}
