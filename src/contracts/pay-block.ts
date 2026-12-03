import { z } from "zod";
import { HowToPayKindSchema } from "@/contracts/how-to-pay";

const SourcedSchema = z.object({ text: z.string(), sourceUrl: z.url() });

// What a guest is told about paying for a confirmed booking. The guest always pays the business itself.
export const PayBlockSchema = z.object({
  // `total` is set only when a per person price for the booked offer is on the business's own site.
  // It is price per person times people, in euro. No price on the site: no total, and `text` says so.
  whatToPay: z.object({
    text: z.string(),
    total: z.number().positive().optional(),
    currency: z.literal("EUR").optional(),
    pricePerPerson: z.number().positive().optional(),
    people: z.number().int().positive().optional(),
    offer: z.string().optional(),
    priceAsWritten: z.string().optional(),
    sourceUrl: z.url().optional(),
  }),
  // `url` only for payment_link: the business's own payment page. Findland shows it and never processes it.
  howToPay: z.object({ kind: HowToPayKindSchema, text: z.string(), url: z.url().optional() }),
  // A sentence about payment from the business's own pages (deposit, pay on site), word for word.
  paymentTerms: SourcedSchema.optional(),
  // The cancellation sentence from the business's own pages, when it states one.
  cancellation: SourcedSchema.optional(),
  // Who gets the money. Always the business, never Findland.
  paidTo: z.string(),
});
export type PayBlock = z.infer<typeof PayBlockSchema>;
