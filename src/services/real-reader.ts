import type { AnswerReader } from "@/contracts/answer-reader";
import { ClaudeAnswerReader } from "@/reader/claude-answer-reader";

export function realReader(): AnswerReader {
  return new ClaudeAnswerReader();
}
