import { shareOk, sharePicture } from "@/act/share";

// The newest masked picture of the run on show, for the share view only.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const share = await shareOk((await ctx.params).token);
  if (!share) return new Response("Not found", { status: 404 });
  const data = await sharePicture();
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" },
  });
}
