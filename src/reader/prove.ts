// Proof for task c3: six owner answers through the real reader, with the result and time of each.
// Run: pnpm dlx tsx --env-file=.env.local src/reader/prove.ts
import type { BookingRequest } from "@/contracts/booking-request";
import { ClaudeAnswerReader } from "@/reader/claude-answer-reader";

const request: BookingRequest = {
  doorId: "demo-plumber",
  what: "Fix a leaking pipe under the kitchen sink",
  when: "2026-12-04T09:00:00+02:00",
  partySize: 1,
  guestName: "Guest",
};

const answers = [
  "yes that works",
  "no we are full",
  "can they come at 11 instead",
  "uh yeah yeah fine, tell them to ring the bell twice, the buzzer is broken",
  "hmm nine is tough, I'm on another job, but half past one I could do it",
  "ei käy yhdeksältä, pakettiauto on korjaamolla, mutta maanantaina kymmeneltä onnistuu",
];

async function main() {
  const reader = new ClaudeAnswerReader();
  for (const said of answers) {
    const started = performance.now();
    const answer = await reader.read(said, request);
    const ms = Math.round(performance.now() - started);
    console.log(
      `${String(ms).padStart(5)}ms  ${answer.kind.padEnd(10)} ${(answer.otherTime ?? "").padEnd(25)} ${answer.readBy}  <- "${said}"`,
    );
  }
}

main();
