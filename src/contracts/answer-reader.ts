import type { BookingRequest } from "@/contracts/booking-request";
import type { OwnerAnswer } from "@/contracts/owner-answer";

export interface AnswerReader {
  read(said: string, request: BookingRequest): Promise<OwnerAnswer>;
}
