import { z } from "zod";

export const BookingRequestSchema = z.object({
  doorId: z.string(),
  what: z.string().min(1),
  when: z.iso.datetime({ offset: true, local: true }),
  partySize: z.number().int().positive(),
  guestName: z.string().min(1),
  idempotencyKey: z.string().optional(),
});

export type BookingRequest = z.infer<typeof BookingRequestSchema>;
