import type { Wallet } from "@/contracts/wallet";

export type HoldResult = { ok: true } | { ok: false; reason: "empty" };
export type ChargeResult = { chargeId: string; alreadyCharged: boolean };

export interface WalletService {
  balance(doorId: string): Promise<Wallet>;
  topUpLink(doorId: string): Promise<string>;
  hold(doorId: string, bookingId: string): Promise<HoldResult>;
  charge(doorId: string, bookingId: string): Promise<ChargeResult>;
  release(doorId: string, bookingId: string): Promise<void>;
}
