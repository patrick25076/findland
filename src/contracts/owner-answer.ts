import { z } from "zod";

export const OwnerAnswerSchema = z.object({
  kind: z.enum(["yes", "no", "other_time"]),
  otherTime: z.iso.datetime({ offset: true, local: true }).optional(),
  said: z.string().optional(),
  readBy: z.string().optional(),
});

export type OwnerAnswer = z.infer<typeof OwnerAnswerSchema>;
