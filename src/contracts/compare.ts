import { z } from "zod";

// One value in a compare table, with the page it came from and the words on that page.
export const CompareValueSchema = z.object({
  value: z.string(),
  source: z.url(),
  quote: z.string().optional(),
});
export type CompareValue = z.infer<typeof CompareValueSchema>;

export const CompareRowSchema = z.object({
  business: z.string(),
  // Set when the business is one of our doors.
  doorId: z.string().optional(),
  website: z.string().optional(),
  offer: CompareValueSchema,
  // Price for one adult in euro. Missing when the business prints no price.
  priceAdultEur: z.number().optional(),
  price: CompareValueSchema.optional(),
  duration: CompareValueSchema.optional(),
  groupSize: CompareValueSchema.optional(),
  included: CompareValueSchema.optional(),
  howToBook: CompareValueSchema.optional(),
  // How many offers of this kind were read for the business. The row shows the cheapest one with a price.
  offersRead: z.number().int(),
});
export type CompareRow = z.infer<typeof CompareRowSchema>;

export const CompareTableSchema = z.object({
  kind: z.string(),
  town: z.string(),
  builtAt: z.iso.datetime({ offset: true }),
  buildSeconds: z.number(),
  // Keenable SELECT result set the rows were reduced from. It can be queried again.
  resultSetId: z.string(),
  pagesRead: z.number().int(),
  extractedRows: z.number().int(),
  rows: z.array(CompareRowSchema),
});
export type CompareTable = z.infer<typeof CompareTableSchema>;
