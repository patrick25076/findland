import { FILE_KINDS, getBoatFillFile, type FileKind } from "@/owner-channel/form/boat-fill";

// The proof of one browser fill: before.png, after.png or video.mp4, as kept by /api/form/fill.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const bookingId = q.get("bookingId") ?? "";
  const kind = q.get("kind") as FileKind;
  if (!bookingId || !FILE_KINDS.includes(kind)) return new Response("Send bookingId and kind", { status: 400 });
  const data = await getBoatFillFile(bookingId, kind);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": kind === "video" ? "video/mp4" : "image/png", "Cache-Control": "private, max-age=3600" },
  });
}
