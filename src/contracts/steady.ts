import { z } from "zod";

// What two kept copies of a business's home page (Keenable Time Machine) both say. Task tm2.
// Present only when the door's phone or at least two of its offers are on both copies.
export const SteadySchema = z.object({
  line: z.string(),
  url: z.url(),
  oldestCopy: z.iso.datetime({ offset: true }),
  newestCopy: z.iso.datetime({ offset: true }),
  monthsApart: z.number().int().positive(),
  copiesKept: z.number().int().min(2),
  phone: z.string().optional(),
  offers: z.array(z.string()),
  sources: z.array(z.object({ label: z.string(), href: z.string() })).length(2),
});

export type Steady = z.infer<typeof SteadySchema>;
