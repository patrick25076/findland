import { getShot } from "@/act/run";

// One picture of a booking run: latest, review (the last page before the yes), confirmation, or step-N.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const name = q.get("name") ?? "latest";
  const data = await getShot(q.get("id") ?? "", name);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": name === "latest" ? "no-store" : "private, max-age=600", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" },
  });
}
