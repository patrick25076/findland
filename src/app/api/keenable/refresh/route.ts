import { z } from "zod";
import { stageRefusal } from "@/safety/stage-key";
import { refreshDoor } from "@/keenable/monitor/refresh";

export const maxDuration = 120;

const Input = z.object({ doorId: z.string().min(1) });

export async function POST(req: Request) {
  const refused = stageRefusal(req);
  if (refused) return refused;
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Send { doorId }" }, { status: 400 });
  try {
    return Response.json(await refreshDoor(parsed.data.doorId));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
