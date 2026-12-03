// Proof for task p1, against CREEM test mode. Never prints a key or a secret.
// pnpm dlx tsx --env-file=.env.local src/creem/proof-fee.ts            -> fee 3 door: free grant, hold, charge twice, refuse
// pnpm dlx tsx --env-file=.env.local src/creem/proof-fee.ts seed <id>  -> put a proof plumber door in the shared store
// pnpm dlx tsx --env-file=.env.local src/creem/proof-fee.ts set <id> <credits>  -> bring a proof wallet to a balance
// pnpm dlx tsx --env-file=.env.local src/creem/proof-fee.ts remove <id>
import { randomUUID } from "node:crypto";
import { DoorSchema, type Door } from "@/contracts/door";
import type { Store } from "@/contracts/store";
import { creem } from "@/creem/creem-api";
import { CreemWallet } from "@/creem/creem-wallet";
import { FakeStore } from "@/fakes/fake-store";
import { feeFor, withFee } from "@/pricing/fee";

const site = "https://putki-proof.example";
const readAt = new Date().toISOString();

function plumber(id: string, status: Door["status"]): Door {
  const door = DoorSchema.parse({
    id,
    name: "Putkiliike Proof",
    town: "Rovaniemi",
    website: site,
    offers: [{ name: "Leak repair" }, { name: "Pipe renovation" }],
    hours: "Mon to Fri 8:00 to 16:00",
    phone: "+358 40 000 0001",
    bookingMethod: "phone",
    status,
    limits: { maxPartySize: 4, days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], fromHour: 0, toHour: 24 },
    reachBy: "link",
    facts: [
      { about: "offer", value: "Leak repair", sourceUrl: `${site}/palvelut`, readAt },
      { about: "bookingMethod", value: "Call us to book a visit", sourceUrl: `${site}/yhteystiedot`, readAt },
    ],
  });
  return status === "unclaimed" ? door : withFee(door, feeFor(door));
}

async function setBalance(wallet: CreemWallet, doorId: string, target: number) {
  const { accountId } = await wallet.accountIds(doorId);
  const now = (await wallet.balance(doorId)).credits;
  if (now === target) return;
  const ref = `proof-set-${randomUUID()}`;
  await creem("POST", `/v1/customer-credits/accounts/${accountId}/${target > now ? "credit" : "debit"}`, {
    amount: String(Math.abs(target - now)),
    reference: ref,
    idempotency_key: ref,
  });
}

async function shared(): Promise<Store> {
  const { sharedStore, storeStatus } = await import("@/store/shared");
  if (storeStatus().kind !== "redis") throw new Error("shared store env is missing");
  return sharedStore;
}

async function main() {
  const [step, id, amount] = process.argv.slice(2);

  // again <doorId> <bookingId>: charge an already charged booking twice more. Once through the shared store
  // (the wallet sees the charge id on the booking) and once straight at CREEM (same repeat-safe key).
  if (step === "again") {
    const viaStore = new CreemWallet(await shared());
    const before = (await viaStore.balance(id)).credits;
    const a = await viaStore.charge(id, amount);
    const blank = new FakeStore();
    await blank.saveDoor(plumber(id, "claimed"));
    const b = await new CreemWallet(blank).charge(id, amount);
    const after = (await viaStore.balance(id)).credits;
    console.log(`again ${amount}: before ${before}, after ${after}, charge ${a.chargeId} already=${a.alreadyCharged}, at CREEM ${b.chargeId} already=${b.alreadyCharged}`);
    if (before !== after || !a.alreadyCharged || !b.alreadyCharged || a.chargeId !== b.chargeId) throw new Error("FAILED: second charge moved the wallet");
    return;
  }

  if (step === "seed" || step === "set" || step === "remove") {
    if (!id?.startsWith("p1-proof-")) throw new Error("proof door ids start with p1-proof-");
    const store = await shared();
    const wallet = new CreemWallet(store);
    if (step === "seed") {
      await store.saveDoor(plumber(id, amount === "claimed" ? "claimed" : "unclaimed"));
    } else if (step === "set") {
      await setBalance(wallet, id, Number(amount));
    } else {
      await setBalance(wallet, id, 0);
      const { Redis } = await import("@upstash/redis");
      const { redisEnv } = await import("@/store/redis-client");
      const redis = new Redis(redisEnv()!);
      const bookings = await store.listBookings(id);
      for (const b of bookings) {
        await redis.del(`findland:booking:${b.id}`);
        await redis.srem("findland:bookings", b.id);
      }
      await redis.del(`findland:door:${id}`, `findland:bookings:door:${id}`);
      await redis.srem("findland:doors", id);
      console.log(`removed ${id} and ${bookings.length} bookings`);
      return;
    }
    const door = await store.getDoor(id);
    const w = await wallet.balance(id);
    console.log(`${step} ${id}: door ${door?.status ?? "gone"}, fee ${door?.creditsPerBooking ?? "-"}, credits ${w.credits}, held ${w.held}`);
    return;
  }

  const doorId = `p1-proof-${Date.now()}`;
  const store = new FakeStore();
  await store.saveDoor(plumber(doorId, "claimed"));
  const wallet = new CreemWallet(store);
  const show = async (label: string) => {
    const w = await wallet.balance(doorId);
    console.log(`${label.padEnd(44)} credits ${w.credits}, held ${w.held}, door ${(await store.getDoor(doorId))?.status}`);
    return w;
  };
  const must = (ok: boolean, what: string) => {
    if (!ok) throw new Error(`FAILED: ${what}`);
  };

  console.log(`door ${doorId}: plumber, no prices, fee ${(await store.getDoor(doorId))?.creditsPerBooking} credits`);
  must((await show("start")).credits === 0, "new wallet starts at 0");
  const g1 = await wallet.grantFreeBookings(doorId);
  must((await show(`free grant (already=${g1.alreadyGranted})`)).credits === 15, "5 free bookings at fee 3 = 15");
  const g2 = await wallet.grantFreeBookings(doorId);
  must((await show(`free grant again (already=${g2.alreadyGranted})`)).credits === 15 && g2.alreadyGranted, "grant once");

  const b1 = `proof-${randomUUID()}`;
  must((await wallet.hold(doorId, b1)).ok, "hold");
  must((await show("hold booking 1")).held === 3, "hold is 3 credits");
  const c1 = await wallet.charge(doorId, b1);
  must((await show(`charge 1 (already=${c1.alreadyCharged})`)).credits === 12, "charge takes 3");
  const c2 = await wallet.charge(doorId, b1);
  must((await show(`charge 1 again (already=${c2.alreadyCharged})`)).credits === 12, "second charge takes nothing");
  must(c2.alreadyCharged && c1.chargeId === c2.chargeId, "same charge id");

  await setBalance(wallet, doorId, 2);
  const w = await show("wallet brought to 2, fee is 3");
  must((await store.getDoor(doorId))?.status === "paused", "door paused when it cannot cover one booking");
  must(w.credits === 2, "2 credits");
  const h = await wallet.hold(doorId, `proof-${randomUUID()}`);
  must(!h.ok, "hold refused at 2 credits with fee 3");
  console.log(`hold with 2 credits and fee 3: ok=${h.ok}`);

  await setBalance(wallet, doorId, 3);
  await show("wallet brought to 3");
  must((await store.getDoor(doorId))?.status === "claimed", "door open again at 3");
  await setBalance(wallet, doorId, 0);
  for (const e of await store.listLog()) console.log(`log: ${e.kind} ${e.text}`);
  console.log("ALL OK");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
