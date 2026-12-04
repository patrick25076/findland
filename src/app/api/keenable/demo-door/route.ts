import { buildDemoDoor } from "@/keenable/monitor/refresh";
import { stageRefusal } from "@/safety/stage-key";

export const maxDuration = 60;

export async function POST(req: Request) {
  const refused = stageRefusal(req);
  if (refused) return refused;
  try {
    const door = await buildDemoDoor(new URL(req.url).origin);
    return Response.json({ door });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
