import { fakes } from "@/fakes/instances";
import { creemWallet } from "@/creem/instance";
import { handleCreemWebhook } from "@/creem/webhook";

export async function POST(request: Request) {
  const secret = process.env.CREEM_WEBHOOK_SECRET;
  if (!secret) return new Response("webhook secret not set", { status: 503 });
  const rawBody = await request.text();
  const result = await handleCreemWebhook(rawBody, request.headers.get("creem-signature"), {
    secret,
    wallet: creemWallet,
    store: fakes.store,
  });
  return new Response(result.text, { status: result.status });
}
