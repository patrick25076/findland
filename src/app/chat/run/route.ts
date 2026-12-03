import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { runChat, type ChatEvent } from "../agent";

export const maxDuration = 300;

const Body = z.object({
  guestName: z.string().trim().min(1).max(80).default("Chat guest"),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.union([z.string().min(1).max(4000), z.array(z.unknown())]) }))
    .min(1)
    .max(80),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.message }, { status: 400 });
  const { guestName, messages } = parsed.data;

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: ChatEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        const history = await runChat(messages as Anthropic.Beta.BetaMessageParam[], guestName, emit);
        emit({ type: "history", messages: history });
      } catch (e) {
        console.log(`chat run error ${String(e)}`);
        emit({ type: "error", text: "Something went wrong. Try again." });
      }
      emit({ type: "done" });
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
