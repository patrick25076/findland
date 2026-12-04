import { z } from "zod";
import { appUrl } from "@/act/rules";
import { currentShare, startShare, stopShare } from "@/act/share";
import { stageRefusal } from "@/safety/stage-key";

// Start or stop the 10 minute share view. Team only: it needs the stage key. The address it gives opens without one.
const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };
const Body = z.object({ action: z.enum(["start", "stop"]) });

const shown = (s: { token: string; until: number } | null) => ({ sharing: Boolean(s), url: s ? `${appUrl()}/live/share/${s.token}` : null, endsAt: s?.until ?? null, serverNow: Date.now() });

export async function GET(req: Request) {
  const no = stageRefusal(req);
  if (no) return no;
  return Response.json(shown(await currentShare()), { headers: HEADERS });
}

export async function POST(req: Request) {
  const no = stageRefusal(req);
  if (no) return no;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { action: start | stop }" }, { status: 400, headers: HEADERS });
  if (parsed.data.action === "stop") {
    await stopShare();
    console.log("[act] share stop ok");
    return Response.json(shown(null), { headers: HEADERS });
  }
  const share = await startShare();
  console.log("[act] share start ok");
  return Response.json(shown(share), { headers: HEADERS });
}
