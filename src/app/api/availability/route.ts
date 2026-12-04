import { CheckIdInput, CheckInput, checkAvailability, getAvailability } from "@/availability/check";

// The same check the connector runs, for the "Check a date" box on a business page and for /live.
export const maxDuration = 60;

export async function POST(req: Request) {
  const parsed = CheckInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send businessId, date (YYYY-MM-DD), people and optionally offer." }, { status: 400 });
  return Response.json(await checkAvailability(parsed.data));
}

export async function GET(req: Request) {
  const parsed = CheckIdInput.safeParse({ checkId: new URL(req.url).searchParams.get("checkId") ?? "" });
  if (!parsed.success) return Response.json({ error: "Send checkId." }, { status: 400 });
  const out = await getAvailability(parsed.data);
  return Response.json(out, { status: "error" in out ? 404 : 200 });
}
