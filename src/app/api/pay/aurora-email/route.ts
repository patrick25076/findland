// The evening job: one northern lights email per pass holder who asked for it, only on a good night.
// While the email is on, only a caller with CRON_SECRET may run it (Vercel's cron sends it by itself).
// It sends at most one email a night per pass, however often it runs.
import { auroraEmailOn, sendAuroraEmails } from "@/pay/aurora-email";

export const maxDuration = 60;

export async function GET(request: Request) {
  if (auroraEmailOn()) {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "not allowed" }, { status: 401 });
  }
  const out = await sendAuroraEmails();
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
