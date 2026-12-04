import { CheckIdInput, CheckInput, checkAvailability, getAvailability } from "@/availability/check";
import { liveOperatorFor as operatorFor, offerList } from "@/availability/operators";
import { callerOf, checkLimit } from "@/safe/limits";

// The same check the connector runs, for the "Check a date" box on a business card and for /live.
export const maxDuration = 60;

export async function POST(req: Request) {
  // The same 30 checks a minute per caller as the connector: each check can start a paid cloud browser.
  const limited = await checkLimit(callerOf(req.headers), "check_availability");
  if (limited) return Response.json({ error: limited.message }, { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } });
  const parsed = CheckInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send businessId, date (YYYY-MM-DD), people and optionally offer." }, { status: 400 });
  return Response.json(await checkAvailability(parsed.data));
}

// ?checkId= : the result of a check. ?businessId= : whether we can read this business's calendar, and what it sells there.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const businessId = q.get("businessId");
  if (businessId) {
    const op = operatorFor(businessId);
    const today = new Date().toISOString().slice(0, 10);
    return Response.json(
      { businessId, canCheck: Boolean(op), system: op ? { bokun: "Bokun", fareharbor: "FareHarbor", johku: "Johku" }[op.system] : undefined, offers: op ? offerList(op, q.get("date") ?? today) : [] },
      { headers: { "cache-control": "public, max-age=300" } },
    );
  }
  const parsed = CheckIdInput.safeParse({ checkId: q.get("checkId") ?? "" });
  if (!parsed.success) return Response.json({ error: "Send checkId or businessId." }, { status: 400 });
  const out = await getAvailability(parsed.data);
  return Response.json(out, { status: "error" in out ? 404 : 200, headers: { "cache-control": "no-store" } });
}
