import { z } from "zod";

export const LogKindSchema = z.enum(["tool_call", "booking", "wallet", "owner", "door", "refusal", "error"]);
export type LogKind = z.infer<typeof LogKindSchema>;

export const LogEventSchema = z.object({
  at: z.iso.datetime({ offset: true }),
  kind: LogKindSchema,
  doorId: z.string().optional(),
  bookingId: z.string().optional(),
  text: z.string(),
});

export type LogEvent = z.infer<typeof LogEventSchema>;
