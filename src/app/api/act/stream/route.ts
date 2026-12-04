import { RUN_ID } from "@/act/run";
import { frameStream } from "@/act/stream";

// The moving picture of one run, by its run id (the same openness as the still picture: the id is long and random, and
// every frame is hidden on the machine before it leaves). For the picture in a browser tab, not for a chat card.
export const maxDuration = 300;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!RUN_ID.test(id)) return new Response("Not found", { status: 404 });
  return frameStream(async () => id);
}
