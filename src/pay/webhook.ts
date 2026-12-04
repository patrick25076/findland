import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { creemMode, webhookSecrets, type CreemMode, type Env } from "@/pay/mode";

// One address (/api/creem/webhook) takes every CREEM event. The signature decides which mode an event
// belongs to: it is checked with the secret of the mode the site runs in, and with the test secret for the
// demo farm's wallet, which always lives in test mode.
// RULE: a sale is fulfilled only when the event is signed for the mode the site runs in. A test event can
// never hand out a pass or a listing on a live site.

const EventSchema = z.object({
  id: z.string(),
  eventType: z.string(),
  object: z.record(z.string(), z.unknown()),
});

function signed(rawBody: string, signature: string, secret: string): boolean {
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type WebhookDeps = {
  env?: Env;
  /** The demo wallet's handler (credits events). Called only for an event signed with the test secret. */
  wallet(rawBody: string, signature: string, secret: string): Promise<{ status: number; text: string }>;
  /** A paid checkout in the mode the site runs in. Must be safe to call twice. */
  paid(checkoutId: string, mode: CreemMode): Promise<void>;
};

export async function routeCreemWebhook(
  rawBody: string,
  signature: string | null,
  deps: WebhookDeps,
): Promise<{ status: number; text: string }> {
  const env = deps.env ?? process.env;
  const secrets = webhookSecrets(env);
  if (secrets.length === 0) return { status: 503, text: "webhook secret not set" };
  const match = signature ? secrets.find((s) => signed(rawBody, signature, s.secret)) : undefined;
  if (!match || !signature) return { status: 401, text: "bad signature" };

  let event: z.infer<typeof EventSchema>;
  try {
    event = EventSchema.parse(JSON.parse(rawBody));
  } catch {
    return { status: 400, text: "bad event" };
  }

  if (event.eventType === "checkout.completed") {
    if (match.mode !== creemMode(env)) return { status: 200, text: `ignored: ${match.mode} event on a ${creemMode(env)} site` };
    const checkoutId = typeof event.object.id === "string" ? event.object.id : "";
    if (!checkoutId) return { status: 400, text: "bad event" };
    await deps.paid(checkoutId, match.mode);
    return { status: 200, text: "ok" };
  }
  if (match.mode === "test") return deps.wallet(rawBody, signature, match.secret);
  return { status: 200, text: "ignored" };
}
