import { shareOk, shownRunIdFor } from "@/act/share";
import { frameStream } from "@/act/stream";

// The share view's moving picture: the run on show, for as long as the 10 minute address lives.
export const maxDuration = 300;

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token;
  if (!(await shareOk(token))) return new Response("Not found", { status: 404 });
  return frameStream(async () => ((await shareOk(token)) ? await shownRunIdFor() : null));
}
