import type { Booking } from "@/contracts/booking";
import type { Store } from "@/contracts/store";
import type { Wallet } from "@/contracts/wallet";
import type { ChargeResult, HoldResult, WalletService } from "@/contracts/wallet-service";
import { creem, CreemError } from "@/creem/creem-api";
import { creditsFor, feeForBooking, FREE_BOOKINGS, PACK_SIZES, type PackSize } from "@/pricing/fee";

const BUCKET = "default";

// 1 credit = 1 euro. Three packs, created from code on first use.
export function packFor(credits: PackSize) {
  return {
    externalId: `findland-credits-${credits}`,
    name: `Findland credits (${credits})`,
    description: `${credits} credits for ${credits} euro. Credits are used only when a booking is confirmed and not cancelled.`,
    credits,
    priceCents: credits * 100,
  };
}

export function packSize(value: unknown): PackSize {
  const n = Number(value);
  return PACK_SIZES.find((s) => s === n) ?? PACK_SIZES[0];
}

const HOLDING = new Set(["confirmed", "in_window"]);
const DONE = new Set(["charged", "cancelled", "declined", "refused"]);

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

const creditWord = (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`;

export class CreemWallet implements WalletService {
  private ids = new Map<string, Ids>();
  private doorByCustomer = new Map<string, string>();
  private holds = new Map<string, Set<string>>();
  private packIds = new Map<PackSize, string>();

  constructor(
    private store?: Store,
    private appUrl = process.env.APP_URL ?? "https://findland-app.vercel.app",
  ) {}

  async packProductId(credits: PackSize): Promise<string> {
    const known = this.packIds.get(credits);
    if (known) return known;
    const pack = packFor(credits);
    const { data } = await creem<{ id: string }>("POST", "/v1/products", {
      external_id: pack.externalId,
      name: pack.name,
      description: pack.description,
      price: pack.priceCents,
      currency: "EUR",
      billing_type: "onetime",
      features: [
        {
          type: "customerCredits",
          description: `${pack.credits} credits`,
          customer_credits: { amount: String(pack.credits), unit_label: "credits", bucket_name: BUCKET },
        },
      ],
    });
    this.packIds.set(credits, data.id);
    return data.id;
  }

  // What one confirmed booking costs this door, in credits. Set at claim, read from the door every time.
  private async fee(doorId: string): Promise<number> {
    return creditsFor(await this.store?.getDoor(doorId));
  }

  // This booking's fee: €3, or 2% up to €8 when it is worth over €150. Without the door or booking: the door's fee.
  private async bookingFee(doorId: string, bookingId: string, known?: Booking | null): Promise<number> {
    const [door, booking] = await Promise.all([this.store?.getDoor(doorId), known ?? this.store?.getBooking(bookingId)]);
    return door && booking ? feeForBooking(door, booking.request) : this.fee(doorId);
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
    let account = list.data.data.find((a) => a.name === BUCKET);
    if (!account) {
      account = (
        await creem<Account>("POST", "/v1/customer-credits/accounts", {
          customer_id: customer.id,
          name: BUCKET,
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
    const mine = this.holds.get(doorId);
    const held = new Set(mine ?? []);
    if (this.store) {
      for (const b of await this.store.listBookings(doorId)) {
        if (HOLDING.has(b.status) && !b.chargeId) held.add(b.id);
        else if (b.chargeId || DONE.has(b.status)) {
          // Another server instance charged or released it: forget the hold kept in this one's memory.
          held.delete(b.id);
          mine?.delete(b.id);
        }
      }
    }
    return held;
  }

  // held is in credits: the door's fee for every booking still in its cancel window.
  // Reading the balance also keeps the door in step: paused while the wallet cannot cover one booking.
  async balance(doorId: string): Promise<Wallet> {
    const [credits, held, fee] = await Promise.all([this.credits(doorId), this.heldIds(doorId), this.fee(doorId)]);
    const wallet = { doorId, credits, held: Math.min(credits, held.size * fee) };
    await this.setPaused(doorId, wallet.credits - wallet.held < fee);
    return wallet;
  }

  // The first 5 confirmed bookings are free. Keyed by the door, so claiming twice grants once.
  async grantFreeBookings(doorId: string, feeCredits?: number): Promise<{ credits: number; alreadyGranted: boolean }> {
    const [{ accountId }, fee] = await Promise.all([this.accountIds(doorId), feeCredits ?? this.fee(doorId)]);
    const credits = FREE_BOOKINGS * fee;
    const key = `free-first-${FREE_BOOKINGS}-${doorId}`;
    try {
      const { replay } = await creem("POST", `/v1/customer-credits/accounts/${accountId}/credit`, {
        amount: String(credits),
        reference: key,
        idempotency_key: key,
      });
      if (!replay) {
        await this.store?.log({
          kind: "wallet",
          doorId,
          text: `${credits} free credits granted in CREEM: the first ${FREE_BOOKINGS} confirmed bookings`,
        });
      }
      return { credits, alreadyGranted: replay };
    } catch (e) {
      // Same key with another amount: the grant was made earlier at another fee. Never grant again.
      if (e instanceof CreemError && (e.status === 409 || e.status === 422)) return { credits: 0, alreadyGranted: true };
      throw e;
    }
  }

  async topUpLink(doorId: string, packCredits?: number): Promise<string> {
    const [productId, { customerId }] = await Promise.all([
      this.packProductId(packSize(packCredits)),
      this.accountIds(doorId),
    ]);
    const { data } = await creem<{ checkout_url: string }>("POST", "/v1/checkouts", {
      product_id: productId,
      request_id: `topup-${doorId}-${Date.now()}`,
      success_url: `${this.appUrl}/claim/${encodeURIComponent(doorId)}`,
      customer: { id: customerId },
      metadata: { doorId },
    });
    return data.checkout_url;
  }

  async hold(doorId: string, bookingId: string): Promise<HoldResult> {
    const held = await this.heldIds(doorId);
    if (held.has(bookingId)) return { ok: true };
    const [credits, base, fee] = await Promise.all([this.credits(doorId), this.fee(doorId), this.bookingFee(doorId, bookingId)]);
    if (credits - held.size * base < fee) {
      await this.setPaused(doorId, true);
      return { ok: false, reason: "empty" };
    }
    if (!this.holds.has(doorId)) this.holds.set(doorId, new Set());
    this.holds.get(doorId)!.add(bookingId);
    await this.store?.log({ kind: "wallet", doorId, bookingId, text: `${creditWord(fee)} held for this booking` });
    return { ok: true };
  }

  async charge(doorId: string, bookingId: string): Promise<ChargeResult> {
    // A booking that already has a charge is never sent again, so a fee lowered later cannot change it.
    const booking = await this.store?.getBooking(bookingId);
    if (booking?.chargeId) return { chargeId: booking.chargeId, alreadyCharged: true };
    const [{ accountId }, fee] = await Promise.all([this.accountIds(doorId), this.bookingFee(doorId, bookingId, booking)]);
    const { data, replay } = await creem<{ id: string }>(
      "POST",
      `/v1/customer-credits/accounts/${accountId}/debit`,
      { amount: String(fee), reference: bookingId, idempotency_key: `charge-${bookingId}` },
    );
    this.holds.get(doorId)?.delete(bookingId);
    if (!replay) {
      await this.store?.log({ kind: "wallet", doorId, bookingId, text: `${creditWord(fee)} charged in CREEM (${data.id})` });
      const left = await this.credits(doorId);
      if (left < fee) await this.setPaused(doorId, true);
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
      text: paused ? "wallet cannot cover one booking: door paused" : "wallet covers a booking again: door open",
    });
  }
}
