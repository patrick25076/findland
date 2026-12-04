import { intelSize, localTips, travellersSay, TipsInput } from "@/intel/tips";

// Read only. ?doorId=...&name=... gives the "travellers say" block of one business (the card reads it),
// ?q=... answers a question the way the tool local_tips does. No model and no network behind either.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const doorId = url.searchParams.get("doorId")?.slice(0, 120);
  const q = url.searchParams.get("q")?.slice(0, 300);
  const headers = { "Cache-Control": "public, max-age=300" };
  if (doorId) {
    return Response.json({ doorId, travellersSay: travellersSay(doorId, url.searchParams.get("name")?.slice(0, 120) ?? undefined) ?? null }, { headers });
  }
  if (q) {
    const input = TipsInput.safeParse({ question: q, business: url.searchParams.get("business") ?? undefined, topic: url.searchParams.get("topic") ?? undefined });
    if (!input.success) return Response.json({ error: "Give q (2 to 300 characters) and, if you like, business and topic." }, { status: 400 });
    return Response.json(await localTips(input.data), { headers });
  }
  return Response.json(intelSize(), { headers });
}
