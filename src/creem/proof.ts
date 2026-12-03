// Proof for task c1, against CREEM test mode. Never prints a key or a secret.
// pnpm dlx tsx --env-file=.env.local src/creem/proof.ts link <doorId>    -> balance and a top-up checkout link
// pnpm dlx tsx --env-file=.env.local src/creem/proof.ts charge <doorId>  -> charge one booking twice, replay a webhook twice
import { randomUUID } from "node:crypto";
import { creem } from "@/creem/creem-api";
import { CreemWallet } from "@/creem/creem-wallet";
import { handleCreemWebhook } from "@/creem/webhook";
import { FakeStore } from "@/fakes/fake-store";
import { huskyFarm } from "@/fakes/husky-farm";

type PendingEvent = { id: string; event_type: string; body: string; headers: Record<string, string> };

async function main() {
  const [step, doorId] = process.argv.slice(2);
  if (!step || !doorId) throw new Error("usage: proof.ts link|charge <doorId>");
  const store = new FakeStore();
  await store.saveDoor({ ...huskyFarm, id: doorId, status: "claimed" });
  const wallet = new CreemWallet(store);
  const show = async (label: string) => {
    const w = await wallet.balance(doorId);
    console.log(`${label.padEnd(34)} credits ${w.credits}, held ${w.held}, door ${(await store.getDoor(doorId))?.status}`);
    return w.credits;
  };

  if (step === "link") {
    await show("balance");
    console.log(`top-up link: ${await wallet.topUpLink(doorId)}`);
    return;
  }

  const start = await show("start");
  const bookingId = `proof-${randomUUID()}`;
  const hold = await wallet.hold(doorId, bookingId);
  await show(`hold ${bookingId.slice(0, 14)} ok=${hold.ok}`);
  const first = await wallet.charge(doorId, bookingId);
  const afterFirst = await show(`charge 1 (already=${first.alreadyCharged})`);
  const second = await wallet.charge(doorId, bookingId);
  const afterSecond = await show(`charge 2 (already=${second.alreadyCharged})`);
  if (afterFirst !== start - 1 || afterSecond !== afterFirst || first.chargeId !== second.chargeId) {
    throw new Error("charge is not repeat-safe");
  }

  const { customerId } = await wallet.accountIds(doorId);
  const hook = await creem<{ id: string; secret: string }>("POST", "/v1/webhooks", {
    name: "c1 proof (temporary)",
    delivery_mode: "cli",
    events: ["credits.granted", "credits.consumed"],
  });
  try {
    const { accountId } = await wallet.accountIds(doorId);
    const ref = `proof-grant-${randomUUID()}`;
    await creem("POST", `/v1/customer-credits/accounts/${accountId}/credit`, {
      amount: "1",
      reference: ref,
      idempotency_key: ref,
    });
    const afterGrant = await show("CREEM grants 1 (to get a real event)");
    let event: PendingEvent | undefined;
    for (let i = 0; i < 15 && !event; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const { data } = await creem<{ items?: PendingEvent[]; data?: PendingEvent[] }>(
        "GET",
        `/v1/webhooks/${hook.data.id}/events/pending?limit=50`,
      );
      event = (data.items ?? data.data ?? []).find(
        (e) => e.event_type === "credits.granted" && e.body.includes(customerId) && e.body.includes(ref),
      );
    }
    if (!event) throw new Error("no credits.granted event arrived");
    const sig = event.headers["creem-signature"];
    const deps = { secret: hook.data.secret, wallet, store };
    const d1 = await handleCreemWebhook(event.body, sig, deps);
    const d2 = await handleCreemWebhook(event.body, sig, deps);
    const forged = await handleCreemWebhook(event.body.replace("}", " }"), sig, deps);
    const afterHooks = await show("same webhook delivered twice");
    console.log(`deliveries: ${d1.status} ${d1.text} | ${d2.status} ${d2.text} | tampered body: ${forged.status} ${forged.text}`);
    if (afterHooks !== afterGrant || d2.text !== "already handled" || forged.status !== 401) {
      throw new Error("webhook is not repeat-safe");
    }
  } finally {
    await fetch(`https://test-api.creem.io/v1/webhooks/${hook.data.id}`, {
      method: "DELETE",
      headers: { "x-api-key": process.env.CREEM_TEST_API_KEY ?? "" },
      signal: AbortSignal.timeout(10_000),
    });
  }

  let spent = 0;
  for (;;) {
    const id = `proof-drain-${randomUUID()}`;
    const h = await wallet.hold(doorId, id);
    if (!h.ok) break;
    await wallet.charge(doorId, id);
    spent++;
  }
  await show(`spent ${spent} more, next hold refused`);
  for (const e of await store.listLog()) console.log(`log: ${e.kind} ${e.text}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
