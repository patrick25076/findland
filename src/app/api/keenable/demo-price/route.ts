import { z } from "zod";
import { stageRefusal } from "@/safety/stage-key";
import { getDemoPrice, setDemoPrice } from "@/keenable/monitor/demo-price";

export async function GET() {
  return Response.json({ price: await getDemoPrice() });
}

const Input = z.object({ price: z.number().int().min(1).max(9999) });

export async function POST(req: Request) {
  const refused = stageRefusal(req);
  if (refused) return refused;
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Send { price: 1-9999 }" }, { status: 400 });
  await setDemoPrice(parsed.data.price);
  return Response.json({ price: parsed.data.price });
}
