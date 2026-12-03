import { z } from "zod";

export const WalletSchema = z.object({
  doorId: z.string(),
  credits: z.number().int().min(0),
  held: z.number().int().min(0),
});

export type Wallet = z.infer<typeof WalletSchema>;
