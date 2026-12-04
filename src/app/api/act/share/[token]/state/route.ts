import { shareOk, shareState } from "@/act/share";

// Read only. The address is the key: one long random token, valid for 10 minutes, one at a time.
const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const share = await shareOk((await ctx.params).token);
  if (!share) return Response.json({ ended: true }, { status: 404, headers: HEADERS });
  return Response.json(await shareState(share), { headers: HEADERS });
}
