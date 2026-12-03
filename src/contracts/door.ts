import { z } from "zod";
import { FactSchema } from "@/contracts/fact";
import { HowToPaySchema } from "@/contracts/how-to-pay";

export const DoorStatusSchema = z.enum(["unclaimed", "claimed", "paused", "off"]);
export type DoorStatus = z.infer<typeof DoorStatusSchema>;

export const BookingMethodSchema = z.enum(["phone", "email", "form", "online", "unknown"]);
export type BookingMethod = z.infer<typeof BookingMethodSchema>;

export const WeekdaySchema = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
export type Weekday = z.infer<typeof WeekdaySchema>;

export const OfferSchema = z.object({
  name: z.string(),
  price: z.string().optional(),
});
export type Offer = z.infer<typeof OfferSchema>;

export const DoorLimitsSchema = z.object({
  maxPartySize: z.number().int().positive(),
  days: z.array(WeekdaySchema),
  fromHour: z.number().int().min(0).max(23),
  toHour: z.number().int().min(1).max(24),
});
export type DoorLimits = z.infer<typeof DoorLimitsSchema>;

export const OwnerReachSchema = z.enum(["link", "call"]);
export type OwnerReach = z.infer<typeof OwnerReachSchema>;

export const FeeLevelSchema = z.enum(["small", "standard", "large"]);
export type FeeLevel = z.infer<typeof FeeLevelSchema>;

export const DoorSchema = z.object({
  id: z.string(),
  name: z.string(),
  town: z.string(),
  website: z.url().optional(),
  offers: z.array(OfferSchema),
  hours: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  bookingMethod: BookingMethodSchema,
  status: DoorStatusSchema,
  limits: DoorLimitsSchema.optional(),
  reachBy: OwnerReachSchema.optional(),
  ownerContact: z.string().optional(),
  // The owner's switch at claim: requests may be sent through the business's own website form. Missing means off.
  formOn: z.boolean().optional(),
  facts: z.array(FactSchema),
  // Keenable page monitor on the page the offers came from, started when the owner claims.
  monitorId: z.string().optional(),
  pageVersion: z.number().int().optional(),
  pageFetchedAt: z.iso.datetime({ offset: true }).optional(),
  // Fixed fee per confirmed booking, set when the owner claims. 1 credit = 1 euro. Missing means 1.
  feeLevel: FeeLevelSchema.optional(),
  creditsPerBooking: z.number().int().positive().optional(),
  feeReason: z.string().optional(),
  feeSourceUrl: z.url().optional(),
  // Free confirmed bookings this business still has before it must claim and top up. Missing means 5.
  freeBookingsLeft: z.number().int().min(0).optional(),
  // How the guest pays this business, set by the owner at claim. Missing means the business sends payment details.
  howToPay: HowToPaySchema.optional(),
});

export type Door = z.infer<typeof DoorSchema>;
