import { CreemWallet } from "@/creem/creem-wallet";
import { fakes } from "@/fakes/instances";

const g = globalThis as typeof globalThis & { __creemWallet?: CreemWallet };

export const creemWallet: CreemWallet = (g.__creemWallet ??= new CreemWallet(fakes.store));

export function creemConfigured(): boolean {
  return Boolean(process.env.CREEM_TEST_API_KEY?.startsWith("creem_test_"));
}
