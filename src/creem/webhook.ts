import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Store } from "@/contracts/store";
import type { CreemWallet } from "@/creem/creem-wallet";

const EventSchema = z.object({
  id: z.string(),
  eventType: z.string(),
  object: z.record(z.string(), z.unknown()),
});

const CreditsSchema = z.object({
  customer_id: z.string(),
  amount_minor_units: z.string(),
  balance_after_minor_units: z.string(),
  reference: z.string().optional(),
});

export function signatureIsValid(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type WebhookResult = { status: number; text: string };

const g = globalThis as typeof globalThis & { __creemSeenEvents?: Set<string> };
const seen = (g.__creemSeenEvents ??= new Set<string>());

// Credits are granted by CREEM itself (the pack's customerCredits feature), so a repeated delivery
// can never grant twice. Here we only reopen a paused door and log, both safe to repeat.
export async function handleCreemWebhook(
  rawBody: string,
  signature: string | null,
  deps: { secret: string; wallet: CreemWallet; store: Store },
): Promise<WebhookResult> {
  if (!signatureIsValid(rawBody, signature, deps.secret)) return { status: 401, text: "bad signature" };
  const parsed = EventSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) return { status: 400, text: "bad event" };
  const event = parsed.data;
  if (seen.has(event.id)) return { status: 200, text: "already handled" };

  if (event.eventType === "credits.granted" || event.eventType === "credits.consumed") {
    const c = CreditsSchema.parse(event.object);
    const doorId = await deps.wallet.doorForCustomer(c.customer_id);
    if (doorId) {
      const granted = event.eventType === "credits.granted";
      await deps.store.log({
        kind: "wallet",
        doorId,
        text: `CREEM: ${granted ? "+" : "-"}${c.amount_minor_units} credits, balance ${c.balance_after_minor_units} (${event.id})`,
      });
      if (granted && Number(c.balance_after_minor_units) > 0) await deps.wallet.setPaused(doorId, false);
    }
  }
  seen.add(event.id);
  return { status: 200, text: "ok" };
}
