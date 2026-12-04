import { z } from "zod";
import { actMachines } from "@/act/drive";
import { ensureWarm, setWarm, warmState } from "@/act/warm";
import { stageRefusal } from "@/safety/stage-key";

// The stage switch for a warm browser machine. Team only: it needs the stage key. It holds no guest detail and
// starts no run. A machine here only has the browser driver installed. It costs machine time while it waits,
// so it turns itself off after 30 minutes.
export const maxDuration = 60;

const HEADERS = { "cache-control": "no-store" };
const Body = z.object({ action: z.enum(["on", "off", "ensure"]) });

export async function GET(req: Request) {
  const no = stageRefusal(req);
  if (no) return no;
  return Response.json(await warmState(), { headers: HEADERS });
}

export async function POST(req: Request) {
  const no = stageRefusal(req);
  if (no) return no;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { action: on | off | ensure }" }, { status: 400, headers: HEADERS });
  const machines = actMachines();
  const state = parsed.data.action === "ensure" ? await ensureWarm(machines) : await setWarm(parsed.data.action === "on", machines);
  return Response.json(state, { headers: HEADERS });
}
