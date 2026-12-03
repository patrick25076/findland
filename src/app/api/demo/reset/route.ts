import { z } from "zod";
import { DEMO_DOOR_IDS, resetDemoDoor } from "@/keenable/monitor/demo-reset";

export const maxDuration = 60;

const Input = z.object({
  credits: z.number().int().min(0).max(300).default(30),
  doorId: z.enum(DEMO_DOOR_IDS).default("door-demo-business"),
});

// One step before each demo run: { "credits": 30 } for a known wallet, { "credits": 0 } to empty it.
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Send { credits: 0-300 }" }, { status: 400 });
  try {
    return Response.json(await resetDemoDoor(new URL(req.url).origin, parsed.data.credits, parsed.data.doorId));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
