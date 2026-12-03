// The voice bridge is Python. This script is its way into the shared store and the booking flow, so an answer
// from a bridge call lands on the booking in exactly the shape voice/server.ts writes.
//   node --env-file-if-exists=.env.local --import tsx voice-bridge/store.ts get <bookingId>
//   ... store.ts answer <bookingId>        stdin: { answer: OwnerAnswer, transcript }
//   ... store.ts transcript <bookingId>    stdin: { transcript }
//   ... store.ts unreachable <bookingId>   stdin: { why, transcript }
//   ... store.ts make door-demo-business   a waiting request on a demo business, for a proof call
//   ... store.ts serve -                   stays up: one JSON line in { n, cmd, id, payload }, one line out
//                                          { n, ...result }. Saves the start of a new process per write.
// Prints one JSON line on stdout.
import { OwnerAnswerSchema } from "@/contracts/owner-answer";
import { createBookingFlow, FlowError } from "@/flow/booking-flow";
import { sayWhen, spokenName } from "@/owner-channel/voice/call-script";
import { getServices } from "@/services";
import { createInterface } from "node:readline";
import { z } from "zod";

const OPEN = ["requested", "sent_to_owner"];
const AnswerInput = z.object({ answer: OwnerAnswerSchema, transcript: z.string().optional() });
const TranscriptInput = z.object({ transcript: z.string() });
const UnreachableInput = z.object({ why: z.string(), transcript: z.string() });
const ServeInput = z.object({ n: z.number(), cmd: z.string(), id: z.string(), payload: z.unknown().optional() });

async function stdin(): Promise<unknown> {
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return JSON.parse(data);
}

async function run(cmd: string, id: string, input: () => Promise<unknown>): Promise<unknown> {
  const s = getServices();

  if (cmd === "answer") {
    // The flow reads the booking itself: no read before it, and the transcript is written after the call.
    const { answer } = AnswerInput.parse(await input());
    try {
      const after = await createBookingFlow(s).answer(id, answer);
      return { ok: true, status: after.status };
    } catch (e) {
      if (!(e instanceof FlowError)) throw e;
      return { ok: false, error: e.message };
    }
  }

  if (cmd === "make") {
    if (!id.startsWith("door-demo")) throw new Error("proof requests are made only on demo businesses");
    if (process.env.USE_REAL_VOICE) throw new Error("unset USE_REAL_VOICE: this request must not start a call by itself");
    const asked = await createBookingFlow(s).request({
      doorId: id,
      what: "a leak repair",
      when: "2026-12-04T09:00:00+02:00",
      partySize: 2,
      guestName: "Maria",
      idempotencyKey: `bridge1-proof-${Date.now()}`,
    });
    return { ok: asked.status === "sent_to_owner", bookingId: asked.id, status: asked.status, reason: asked.refusedReason };
  }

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
      ownerAnswer: booking.ownerAnswer,
      transcript: booking.transcript,
      refusedReason: booking.refusedReason,
    };
  }

  if (cmd === "transcript") {
    const { transcript } = TranscriptInput.parse(await input());
    await s.store.saveBooking({ ...booking, transcript });
    return { ok: true, status: booking.status };
  }

  if (cmd === "unreachable") {
    const { why, transcript } = UnreachableInput.parse(await input());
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

async function serve(): Promise<void> {
  getServices();
  console.log(JSON.stringify({ n: 0, ok: true, ready: true }));
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    let n: unknown = null;
    try {
      const req = ServeInput.parse(JSON.parse(line));
      n = req.n;
      const out = (await run(req.cmd, req.id, async () => req.payload ?? {})) as object;
      console.log(JSON.stringify({ n, ...out }));
    } catch (e) {
      console.log(JSON.stringify({ n, ok: false, error: (e as Error).message }));
    }
  }
}

async function main(): Promise<unknown> {
  const [cmd, id] = process.argv.slice(2);
  if (!cmd || !id) throw new Error("usage: store.ts get|answer|transcript|unreachable|make|serve <id>");
  if (cmd === "serve") {
    await serve();
    return { ok: true, ended: true };
  }
  return run(cmd, id, stdin);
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
