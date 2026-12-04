import { z } from "zod";
import { stageRefusal } from "@/safety/stage-key";
import { setHuskyReach } from "@/demo-husky/build";
import { DEMO_DOOR_IDS, resetDemoDoor } from "@/keenable/monitor/demo-reset";

export const maxDuration = 60;

const Input = z.object({
  credits: z.number().int().min(0).max(300).default(30),
  doorId: z.enum(DEMO_DOOR_IDS).default("door-demo-business"),
  // Only for door-demo-husky. A reset always ends on call; "form" flips the switch right after it.
  reach: z.enum(["call", "form"]).optional(),
});

// One step before each demo run: { "credits": 30 } for a known wallet, { "credits": 0 } to empty it.
export async function POST(req: Request) {
  const refused = stageRefusal(req);
  if (refused) return refused;
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Send { credits: 0-300 }" }, { status: 400 });
  try {
    const { credits, doorId, reach } = parsed.data;
    const done = await resetDemoDoor(new URL(req.url).origin, credits, doorId);
    if (doorId !== "door-demo-husky") return Response.json(done);
    if (reach === "form") await setHuskyReach("form");
    return Response.json({ ...done, reachedBy: reach ?? "call" });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
