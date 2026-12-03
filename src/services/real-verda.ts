import type { AnswerReader } from "@/contracts/answer-reader";
import { VerdaAnswerReader } from "@/verda/verda-answer-reader";

export function realVerda(): AnswerReader {
  return new VerdaAnswerReader();
}
