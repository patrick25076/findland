import type { AnswerReader } from "@/contracts/answer-reader";
import type { BookingRequest } from "@/contracts/booking-request";
import type { OwnerAnswer } from "@/contracts/owner-answer";

export class FakeAnswerReader implements AnswerReader {
  async read(said: string, request: BookingRequest): Promise<OwnerAnswer> {
    const text = said.toLowerCase();
    const hour = text.match(/\b(?:at|by)\s+(\d{1,2})\b/);
    if (hour && /instead|how about|could|can they/.test(text)) {
      const when = new Date(request.when);
      when.setUTCHours(Number(hour[1]), 0, 0, 0);
      return { kind: "other_time", otherTime: when.toISOString(), said, readBy: "fake" };
    }
    if (/\b(no|full|cannot|can't|sorry)\b/.test(text)) return { kind: "no", said, readBy: "fake" };
    return { kind: "yes", said, readBy: "fake" };
  }
}
