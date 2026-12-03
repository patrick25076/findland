import type { Wallet } from "@/contracts/wallet";
import type { ChargeResult, HoldResult, WalletService } from "@/contracts/wallet-service";

type Account = { credits: number; holds: Set<string>; charges: Map<string, string> };

export class FakeWallet implements WalletService {
  private accounts = new Map<string, Account>();

  constructor(private startCredits = 3) {}

  private account(doorId: string): Account {
    let a = this.accounts.get(doorId);
    if (!a) {
      a = { credits: this.startCredits, holds: new Set(), charges: new Map() };
      this.accounts.set(doorId, a);
    }
    return a;
  }

  async balance(doorId: string): Promise<Wallet> {
    const a = this.account(doorId);
    return { doorId, credits: a.credits, held: a.holds.size };
  }

  async topUpLink(doorId: string): Promise<string> {
    return `https://fake-checkout.example/top-up?door=${encodeURIComponent(doorId)}`;
  }

  async topUp(doorId: string, credits: number): Promise<void> {
    this.account(doorId).credits += credits;
  }

  async hold(doorId: string, bookingId: string): Promise<HoldResult> {
    const a = this.account(doorId);
    if (a.holds.has(bookingId) || a.charges.has(bookingId)) return { ok: true };
    if (a.credits - a.holds.size <= 0) return { ok: false, reason: "empty" };
    a.holds.add(bookingId);
    return { ok: true };
  }

  async charge(doorId: string, bookingId: string): Promise<ChargeResult> {
    const a = this.account(doorId);
    const done = a.charges.get(bookingId);
    if (done) return { chargeId: done, alreadyCharged: true };
    if (!a.holds.has(bookingId) && a.credits - a.holds.size <= 0) {
      throw new Error(`fake wallet: no credit to charge for ${bookingId}`);
    }
    a.holds.delete(bookingId);
    a.credits -= 1;
    const chargeId = `fake-charge-${bookingId}`;
    a.charges.set(bookingId, chargeId);
    return { chargeId, alreadyCharged: false };
  }

  async release(doorId: string, bookingId: string): Promise<void> {
    this.account(doorId).holds.delete(bookingId);
  }
}
