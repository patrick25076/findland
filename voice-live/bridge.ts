// The live voice service is Python. This small script is its way into the shared store and the booking flow,
// so an answer from a live call lands on the booking in exactly the shape voice/server.ts writes.
//   node --env-file-if-exists=.env.local --import tsx voice-live/bridge.ts get <bookingId>
//   ... bridge.ts answer <bookingId>        stdin: { answer: OwnerAnswer, transcript }
//   ... bridge.ts unreachable <bookingId>   stdin: { why, transcript }
// Prints one JSON line on stdout.
import { OwnerAnswerSchema } from "@/contracts/owner-answer";
import { createBookingFlow, FlowError } from "@/flow/booking-flow";
import { spokenName, sayWhen } from "@/owner-channel/voice/call-script";
import { getServices } from "@/services";
import { z } from "zod";

const OPEN = ["requested", "sent_to_owner"];
const AnswerInput = z.object({ answer: OwnerAnswerSchema, transcript: z.string() });
const UnreachableInput = z.object({ why: z.string(), transcript: z.string() });

async function stdin(): Promise<unknown> {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return JSON.parse(data);
}

async function main(): Promise<unknown> {
  const [cmd, id] = process.argv.slice(2);
  if (!cmd || !id) throw new Error("usage: bridge.ts get|answer|unreachable <bookingId>");
  const s = getServices();
  const booking = await s.store.getBooking(id);
  if (!booking) return { ok: false, error: "no booking with this id" };

  if (cmd === "get") {
    const door = await s.store.getDoor(booking.doorId);
    if (!door) return { ok: false, error: "the booking's business is not in the store" };
    return {
      ok: true,
      open: OPEN.includes(booking.status),
      status: booking.status,
      doorId: door.id,
      business: spokenName(door),
      what: booking.request.what,
      partySize: booking.request.partySize,
      when: booking.request.when,
      whenSpoken: sayWhen(booking.request.when),
      guestName: booking.request.guestName,
    };
  }

  if (cmd === "answer") {
    const { answer, transcript } = AnswerInput.parse(await stdin());
    await s.store.saveBooking({ ...booking, transcript });
    try {
      const after = await createBookingFlow(s).answer(id, answer);
      return { ok: true, status: after.status };
    } catch (e) {
      if (!(e instanceof FlowError)) throw e;
      return { ok: false, error: e.message };
    }
  }

  if (cmd === "unreachable") {
    const { why, transcript } = UnreachableInput.parse(await stdin());
    if (!OPEN.includes(booking.status)) return { ok: true, status: booking.status };
    const reason = `could not reach the business by phone: ${why}`;
    await s.store.saveBooking({
      ...booking,
      status: "refused",
      refusedReason: reason,
      transcript: transcript || undefined,
      updatedAt: new Date().toISOString(),
    });
    await s.store.log({ kind: "refusal", doorId: booking.doorId, bookingId: id, text: `refused: ${reason}` });
    await s.wallet.release(booking.doorId, id);
    return { ok: true, status: "refused" };
  }
  throw new Error(`unknown command ${cmd}`);
}

main()
  .then((out) => {
    console.log(JSON.stringify(out));
    process.exit(0);
  })
  .catch((e) => {
    console.log(JSON.stringify({ ok: false, error: (e as Error).message }));
    process.exit(1);
  });
