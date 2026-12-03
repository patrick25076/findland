import type { Store } from "@/contracts/store";
import type { Wallet } from "@/contracts/wallet";
import type { ChargeResult, HoldResult, WalletService } from "@/contracts/wallet-service";
import { creem, CreemError } from "@/creem/creem-api";

export const PACK = {
  externalId: "findland-booking-credits-10",
  name: "Findland booking credits (10)",
  description: "10 confirmed bookings. One credit is used only when a booking is confirmed and not cancelled.",
  credits: 10,
  priceCents: 1000,
  bucket: "default",
} as const;

const HOLDING = new Set(["confirmed", "in_window"]);

type Ids = { customerId: string; accountId: string };
type Customer = { id: string; external_id?: string };
type Account = { id: string; name: string };

export function customerExternalId(doorId: string) {
  return `door-${doorId}`;
}

function customerEmail(doorId: string) {
  const slug = doorId.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 48);
  return `findland+door-${slug}@example.com`;
}

export class CreemWallet implements WalletService {
  private ids = new Map<string, Ids>();
  private doorByCustomer = new Map<string, string>();
  private holds = new Map<string, Set<string>>();
  private packId?: string;

  constructor(
    private store?: Store,
    private appUrl = process.env.APP_URL ?? "https://findland-app.vercel.app",
  ) {}

  async packProductId(): Promise<string> {
    if (this.packId) return this.packId;
    const { data } = await creem<{ id: string }>("POST", "/v1/products", {
      external_id: PACK.externalId,
      name: PACK.name,
      description: PACK.description,
      price: PACK.priceCents,
      currency: "EUR",
      billing_type: "onetime",
      features: [
        {
          type: "customerCredits",
          description: `${PACK.credits} booking credits`,
          customer_credits: { amount: String(PACK.credits), unit_label: "credits", bucket_name: PACK.bucket },
        },
      ],
    });
    this.packId = data.id;
    return data.id;
  }

  private async customer(doorId: string): Promise<Customer> {
    const email = customerEmail(doorId);
    try {
      return (await creem<Customer>("GET", `/v1/customers?email=${encodeURIComponent(email)}`)).data;
    } catch (e) {
      if (!(e instanceof CreemError) || e.status !== 404) throw e;
    }
    const { data } = await creem<Customer>("POST", "/v1/customers", {
      email,
      name: `Door ${doorId}`,
      external_id: customerExternalId(doorId),
      metadata: { doorId },
      suppress_test_mode_emails: true,
    });
    return data;
  }

  async accountIds(doorId: string): Promise<Ids> {
    const cached = this.ids.get(doorId);
    if (cached) return cached;
    const customer = await this.customer(doorId);
    const list = await creem<{ data: Account[] }>(
      "GET",
      `/v1/customer-credits/accounts?customer_id=${encodeURIComponent(customer.id)}`,
    );
    let account = list.data.data.find((a) => a.name === PACK.bucket);
    if (!account) {
      account = (
        await creem<Account>("POST", "/v1/customer-credits/accounts", {
          customer_id: customer.id,
          name: PACK.bucket,
          unit_label: "credits",
          initial_balance: "0",
        })
      ).data;
    }
    const ids = { customerId: customer.id, accountId: account.id };
    this.ids.set(doorId, ids);
    this.doorByCustomer.set(customer.id, doorId);
    return ids;
  }

  async doorForCustomer(customerId: string): Promise<string | null> {
    const known = this.doorByCustomer.get(customerId);
    if (known) return known;
    const { data } = await creem<Customer>("GET", `/v1/customers?customer_id=${encodeURIComponent(customerId)}`);
    const ext = data.external_id ?? "";
    if (!ext.startsWith("door-")) return null;
    const doorId = ext.slice("door-".length);
    this.doorByCustomer.set(customerId, doorId);
    return doorId;
  }

  private async credits(doorId: string): Promise<number> {
    const { accountId } = await this.accountIds(doorId);
    const { data } = await creem<{ balance: string }>("GET", `/v1/customer-credits/accounts/${accountId}/balance`);
    return Number.parseInt(data.balance, 10);
  }

  private async heldIds(doorId: string): Promise<Set<string>> {
    const held = new Set(this.holds.get(doorId) ?? []);
    if (this.store) {
      for (const b of await this.store.listBookings(doorId)) {
        if (HOLDING.has(b.status) && !b.chargeId) held.add(b.id);
      }
    }
    return held;
  }

  async balance(doorId: string): Promise<Wallet> {
    const [credits, held] = await Promise.all([this.credits(doorId), this.heldIds(doorId)]);
    return { doorId, credits, held: held.size };
  }

  async topUpLink(doorId: string): Promise<string> {
    const [productId, { customerId }] = await Promise.all([this.packProductId(), this.accountIds(doorId)]);
    const { data } = await creem<{ checkout_url: string }>("POST", "/v1/checkouts", {
      product_id: productId,
      request_id: `topup-${doorId}-${Date.now()}`,
      success_url: `${this.appUrl}/api/creem/wallet?doorId=${encodeURIComponent(doorId)}`,
      customer: { id: customerId },
      metadata: { doorId },
    });
    return data.checkout_url;
  }

  async hold(doorId: string, bookingId: string): Promise<HoldResult> {
    const held = await this.heldIds(doorId);
    if (held.has(bookingId)) return { ok: true };
    const credits = await this.credits(doorId);
    if (credits - held.size <= 0) {
      await this.setPaused(doorId, true);
      return { ok: false, reason: "empty" };
    }
    if (!this.holds.has(doorId)) this.holds.set(doorId, new Set());
    this.holds.get(doorId)!.add(bookingId);
    return { ok: true };
  }

  async charge(doorId: string, bookingId: string): Promise<ChargeResult> {
    const { accountId } = await this.accountIds(doorId);
    const { data, replay } = await creem<{ id: string }>(
      "POST",
      `/v1/customer-credits/accounts/${accountId}/debit`,
      { amount: "1", reference: bookingId, idempotency_key: `charge-${bookingId}` },
    );
    this.holds.get(doorId)?.delete(bookingId);
    if (!replay) {
      await this.store?.log({ kind: "wallet", doorId, bookingId, text: `1 credit charged in CREEM (${data.id})` });
      const left = await this.credits(doorId);
      if (left <= 0) await this.setPaused(doorId, true);
    }
    return { chargeId: data.id, alreadyCharged: replay };
  }

  async release(doorId: string, bookingId: string): Promise<void> {
    this.holds.get(doorId)?.delete(bookingId);
    await this.store?.log({ kind: "wallet", doorId, bookingId, text: "hold released, wallet unchanged" });
  }

  async setPaused(doorId: string, paused: boolean): Promise<void> {
    if (!this.store) return;
    const door = await this.store.getDoor(doorId);
    if (!door) return;
    const from = paused ? "claimed" : "paused";
    if (door.status !== from) return;
    const status = paused ? "paused" : "claimed";
    await this.store.saveDoor({ ...door, status });
    await this.store.log({
      kind: paused ? "refusal" : "door",
      doorId,
      text: paused ? "wallet empty: door paused" : "wallet topped up: door open again",
    });
  }
}
