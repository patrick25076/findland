import { z } from "zod";

export const FillResultSchema = z.object({
  bookingId: z.string(),
  status: z.enum(["running", "done", "needs_human", "error"]),
  // True once the submit button was clicked. A job that submitted is never run again.
  submitted: z.boolean(),
  reason: z.string().optional(),
  ms: z.number().optional(),
  finalUrl: z.string().optional(),
  receivedText: z.string().optional(),
  planner: z.string().optional(),
  files: z.object({ before: z.string(), after: z.string(), video: z.string() }).partial().optional(),
});
export type FillResult = z.infer<typeof FillResultSchema>;
