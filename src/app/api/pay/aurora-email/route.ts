// The evening job: one northern lights email per pass holder who asked for it, only on a good night.
// Safe to call by anyone and any number of times: it sends at most one email a night per pass.
import { sendAuroraEmails } from "@/pay/aurora-email";

export const maxDuration = 60;

export async function GET() {
  const out = await sendAuroraEmails();
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
