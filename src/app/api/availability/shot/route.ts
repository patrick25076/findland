import { getShot } from "@/availability/browser-check";
import { sharedLimitStore } from "@/availability/limits";

// The screenshot a read only browser visit took of the operator's booking page, kept 6 hours.
export async function GET(req: Request) {
  const checkId = new URL(req.url).searchParams.get("checkId") ?? "";
  const data = checkId ? await getShot(sharedLimitStore(), checkId) : null;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
}
