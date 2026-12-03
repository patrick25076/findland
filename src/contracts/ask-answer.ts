import { z } from "zod";

// One answer to one question about one business, taken from the business's own pages.
export const AskQuoteSchema = z.object({
  answer: z.string(),
  // The sentence on the page the answer came from, as the page prints it.
  quote: z.string(),
  sourceUrl: z.url(),
});
export type AskQuote = z.infer<typeof AskQuoteSchema>;

export const AskContactSchema = z.object({
  way: z.enum(["phone", "email"]),
  value: z.string(),
  sourceUrl: z.url().optional(),
});
export type AskContact = z.infer<typeof AskContactSchema>;

export const AskAnswerSchema = z.object({
  doorId: z.string(),
  name: z.string(),
  question: z.string(),
  // true: the answer, quote and sourceUrl are set. false: their site does not say, askThem says how to ask.
  stated: z.boolean(),
  answer: z.string().optional(),
  quote: z.string().optional(),
  sourceUrl: z.url().optional(),
  // Other pages of the same site that also answer, in case they differ (for example a page for another season).
  alsoOn: z.array(AskQuoteSchema).optional(),
  askThem: z.array(AskContactSchema).optional(),
  pagesRead: z.array(z.url()),
  readAt: z.iso.datetime({ offset: true }),
  ms: z.number().int(),
  cached: z.boolean(),
  line: z.string(),
});
export type AskAnswer = z.infer<typeof AskAnswerSchema>;
