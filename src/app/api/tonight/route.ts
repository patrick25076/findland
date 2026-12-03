import { connection, type NextRequest } from "next/server";
import { getTonight, switchedOff } from "@/tonight/tonight";

export const maxDuration = 30;

// Read-only. `?off=trains` (or sky, kp, rindex) leaves one source out, the same as the TONIGHT_OFF env flag.
export async function GET(req: NextRequest) {
  await connection();
  const started = Date.now();
  const tonight = await getTonight(switchedOff(req.nextUrl.searchParams.get("off")));
  return Response.json(tonight, {
    headers: { "cache-control": "no-store", "server-timing": `tonight;dur=${Date.now() - started}` },
  });
}
