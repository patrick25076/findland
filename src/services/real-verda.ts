import type { AnswerReader } from "@/contracts/answer-reader";
import { notBuilt } from "@/services/guard";

// Task c2 replaces this body with the Verda answer reader.
export function realVerda(): AnswerReader {
  return notBuilt("USE_REAL_VERDA", "c2-verda-answer-reader");
}
