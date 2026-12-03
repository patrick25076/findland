import { buildDemoDoor } from "@/keenable/monitor/refresh";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const door = await buildDemoDoor(new URL(req.url).origin);
    return Response.json({ door });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
