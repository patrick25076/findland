import { creemConfigured, creemWallet } from "@/creem/instance";
import { stageRefusal } from "@/safety/stage-key";

export async function GET(request: Request) {
  const refused = stageRefusal(request);
  if (refused) return refused;
  const doorId = new URL(request.url).searchParams.get("doorId");
  if (!doorId) return Response.json({ error: "doorId is required" }, { status: 400 });
  if (!creemConfigured()) return Response.json({ error: "CREEM test key not set" }, { status: 503 });
  const pack = Number(new URL(request.url).searchParams.get("pack")) || undefined;
  return Response.redirect(await creemWallet.topUpLink(doorId, pack), 303);
}
