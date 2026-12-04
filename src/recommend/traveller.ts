import { z } from "zod";

// WHO IS TRAVELLING. One optional argument, the same on every tool that takes it. No account and nothing
// stored: it lives for one call. The assistant fills it from what the user already said in the chat.

export const AVOID = ["cold for long", "animals", "crowds", "early starts"] as const;

export const TravellerSchema = z.object({
  adults: z.number().int().min(1).max(20).optional().describe("Number of adults"),
  children: z.array(z.number().int().min(0).max(17)).max(10).optional().describe("Age of each child, e.g. [4, 9]"),
  budget: z
    .union([z.enum(["low", "mid", "high"]), z.number().positive().max(10000)])
    .optional()
    .describe('"low", "mid" or "high", or the most they want to pay per person for one activity in euro, e.g. 150'),
  interests: z.array(z.string().max(40)).max(10).optional().describe('What they like, most wanted first, e.g. ["husky", "photography", "sauna"]'),
  pace: z.enum(["relaxed", "normal", "active"]).optional().describe("relaxed: short and easy things. active: long and sporty ones"),
  hasCar: z.boolean().optional().describe("true when they have a car in Rovaniemi, false when they need a pickup or a place in town"),
  dates: z
    .object({ from: z.string().max(10).describe("First day, e.g. 2026-12-05"), to: z.string().max(10).optional().describe("Last day") })
    .optional()
    .describe("The days they are in town"),
  languages: z.array(z.string().max(30)).max(6).optional().describe('Languages they speak, e.g. ["English", "German"]'),
  avoid: z
    .array(z.string().max(40))
    .max(8)
    .optional()
    .describe('Things to avoid. Known words: "cold for long", "animals", "crowds", "early starts"'),
});
export type Traveller = z.infer<typeof TravellerSchema>;

export const TRAVELLER_ARG = {
  traveller: TravellerSchema.optional().describe(
    "Who is travelling. Fill it from what the user already said in this chat (people, children's ages, budget, interests, pace, car, dates, languages, things to avoid) and send the same object on every call. " +
      "Leave out what the user did not say: never guess a field. Nothing is stored: it is used for this one call only.",
  ),
};

export const TRAVELLER_HELP =
  "Pass traveller on every call, filled from what the user already said (people, children's ages, budget, interests, pace, car, dates, languages, things to avoid). Nothing is stored. ";

export const partySize = (t?: Traveller) => (t ? (t.adults ?? (t.children?.length ? 1 : 2)) + (t.children?.length ?? 0) : 2);
export const youngest = (t?: Traveller) => (t?.children?.length ? Math.min(...t.children) : undefined);
export const avoids = (t: Traveller | undefined, re: RegExp) => Boolean(t?.avoid?.some((a) => re.test(a)));
export const isIsoDay = (s?: string): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)));
