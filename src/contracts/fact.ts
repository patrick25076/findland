import { z } from "zod";

export const FactSchema = z.object({
  about: z.string(),
  value: z.string(),
  sourceUrl: z.url(),
  readAt: z.iso.datetime({ offset: true }),
});

export type Fact = z.infer<typeof FactSchema>;
