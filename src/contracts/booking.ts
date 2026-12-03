import { z } from "zod";
import { BookingRequestSchema } from "@/contracts/booking-request";
import { OwnerAnswerSchema } from "@/contracts/owner-answer";

export const BookingStatusSchema = z.enum([
  "requested",
  "sent_to_owner",
  "confirmed",
  "declined",
  "counter_offer",
  "in_window",
  "charged",
  "cancelled",
  "refused",
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const BookingSchema = z.object({
  id: z.string(),
  doorId: z.string(),
  request: BookingRequestSchema,
  status: BookingStatusSchema,
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  ownerAnswer: OwnerAnswerSchema.optional(),
  windowEndsAt: z.iso.datetime({ offset: true }).optional(),
  chargeId: z.string().optional(),
  refusedReason: z.string().optional(),
  // The way the request really went to the owner, written once when it was sent. "call" only when a call was placed.
  channel: z.enum(["link", "call", "form"]).optional(),
  transcript: z.string().optional(),
  // What the owner typed as the job's value, in euro cents. Never guessed from the page.
  jobValueCents: z.number().int().min(0).optional(),
  // Receipt of what the business page said when the booking was made: Keenable monitor version.
  pageVersion: z.number().int().optional(),
  pageFetchedAt: z.iso.datetime({ offset: true }).optional(),
  // What a confirmed booking used: one of the business's free bookings, or the fee in credits from its wallet.
  paidBy: z.enum(["free", "credits"]).optional(),
  // Demo mode (OUTREACH_MODE=demo): the request was answered by the Findland team, not sent to the business.
  demoMode: z.boolean().optional(),
  demoNote: z.string().optional(),
});

export type Booking = z.infer<typeof BookingSchema>;
