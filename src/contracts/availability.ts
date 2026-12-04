import { z } from "zod";

// What check_availability and get_availability answer. Read from the operator's own booking system, never guessed.
export const AvailabilityTimeSchema = z.object({
  time: z.string().describe("Start time, local, HH:MM"),
  free: z.boolean().describe("Whether the asked number of people fits at this time"),
  seatsLeft: z.number().optional().describe("Seats left at this time, when the system shows it"),
  bookingUrl: z.string().optional().describe("Opens the business's own booking page already on this date and time, when its system has such an address"),
  note: z.string().optional(),
});

export const AvailabilityAlternativeSchema = z.object({
  what: z.enum(["another day", "another tour"]),
  offer: z.object({ id: z.string(), name: z.string() }),
  date: z.string(),
  times: z.array(z.string()).describe("Times with room for the asked number of people. Empty when only the day is known to be open"),
  seatsLeft: z.number().optional(),
  pricePerPerson: z.number().optional(),
  total: z.number().optional(),
  currency: z.string().optional(),
  note: z.string().optional(),
  bookingUrl: z.string(),
});
export type AvailabilityAlternative = z.infer<typeof AvailabilityAlternativeSchema>;

export const AvailabilitySchema = z.object({
  alternatives: z
    .array(AvailabilityAlternativeSchema)
    .optional()
    .describe("When the asked tour has no room: the same business's next two days and other tours of the same kind that do, read live in the same answer"),
  notChecked: z.array(z.string()).optional().describe("Other tours of the same kind this business sells that were not read, for lack of time. Ask again with one as offer"),
  status: z.enum(["done", "checking", "choose_offer", "could_not_read", "no_live_check", "limit"]),
  checkId: z.string().optional(),
  businessId: z.string(),
  businessName: z.string().optional(),
  system: z.string().optional().describe("The booking system the operator uses, e.g. Bokun"),
  offer: z.object({ id: z.string(), name: z.string(), duration: z.string().optional() }).optional(),
  date: z.string(),
  people: z.number(),
  // true or false only when the operator's system was read. null when it was not.
  available: z.boolean().nullable(),
  times: z.array(AvailabilityTimeSchema).default([]),
  pricePerPerson: z.number().optional(),
  total: z.number().optional(),
  currency: z.string().optional(),
  priceNote: z.string().optional(),
  otherFreeDates: z.array(z.string()).optional().describe("Other dates in the same month with room for this group"),
  offers: z.array(z.object({ name: z.string(), fromPrice: z.number().optional(), duration: z.string().optional() })).optional(),
  // Opens the operator's own booking page. The traveller pays the operator there. Findland takes no money.
  bookingUrl: z.string().optional(),
  bookingUrlOpens: z.string().optional().describe("Plain words: what the link opens and what is already filled in"),
  sourceUrl: z.string().optional(),
  readAt: z.string().optional(),
  readBy: z.enum(["booking system address", "browser"]).optional(),
  fromCache: z.boolean().optional(),
  screenshotUrl: z.string().optional(),
  seconds: z.number().optional(),
  note: z.string().describe("One plain line to tell the traveller"),
  nextStep: z.string().optional(),
});
export type Availability = z.infer<typeof AvailabilitySchema>;
export type AvailabilityTime = z.infer<typeof AvailabilityTimeSchema>;
