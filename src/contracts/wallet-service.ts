import type { Wallet } from "@/contracts/wallet";

export type HoldResult = { ok: true } | { ok: false; reason: "empty" };
export type ChargeResult = { chargeId: string; alreadyCharged: boolean };

export interface WalletService {
  balance(doorId: string): Promise<Wallet>;
  // packCredits picks the pack to buy (30, 75 or 150). Without it: the smallest pack.
  topUpLink(doorId: string, packCredits?: number): Promise<string>;
  hold(doorId: string, bookingId: string): Promise<HoldResult>;
  charge(doorId: string, bookingId: string): Promise<ChargeResult>;
  release(doorId: string, bookingId: string): Promise<void>;
}
