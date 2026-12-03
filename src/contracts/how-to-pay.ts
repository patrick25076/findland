import { z } from "zod";

// How the guest pays the business. Findland never takes the guest's money and never processes a payment.
// on_arrival: at the business, `note` says with what ("card or cash").
// payment_link: the business's own payment page (`url`: bank, MobilePay, invoice). We show it, nothing more.
// business_sends: the business sends its payment details itself. Also what a missing value means.
export const HowToPayKindSchema = z.enum(["on_arrival", "payment_link", "business_sends"]);
export type HowToPayKind = z.infer<typeof HowToPayKindSchema>;

export const HowToPaySchema = z.object({
  kind: HowToPayKindSchema,
  note: z.string().max(200).optional(),
  url: z.url().optional(),
});
export type HowToPay = z.infer<typeof HowToPaySchema>;
