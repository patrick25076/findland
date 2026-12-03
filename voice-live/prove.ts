// Proof helper for the live voice call. Makes an open booking on the demo business without ringing anything
// (the request goes out by link), or prints what a call wrote onto a booking.
//   node --env-file-if-exists=.env.local --import tsx voice-live/prove.ts new "<label>"
//   node --env-file-if-exists=.env.local --import tsx voice-live/prove.ts check <bookingId>
import { createBookingFlow } from "@/flow/booking-flow";
import { fakes } from "@/fakes/instances";
import { getServices } from "@/services";

const DOOR_ID = "door-demo-business";

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  const s = getServices();
  if (cmd === "new") {
    const flow = createBookingFlow({ ...s, channel: fakes.channel });
    const b = await flow.request({
      doorId: DOOR_ID,
      what: "a leak repair",
      when: "2026-12-04T09:00:00+02:00",
      partySize: 2,
      guestName: `vl1 proof (${arg ?? "test"})`,
      idempotencyKey: `vl1-proof-${Date.now()}`,
    });
    console.log(JSON.stringify({ id: b.id, status: b.status, refusedReason: b.refusedReason }));
    return;
  }
  if (cmd === "check" && arg) {
    const b = await s.store.getBooking(arg);
    if (!b) throw new Error("no such booking");
    console.log(`status: ${b.status}${b.refusedReason ? ` (${b.refusedReason})` : ""}`);
    console.log(`answer: ${JSON.stringify(b.ownerAnswer ?? null)}`);
    console.log(`transcript:\n${b.transcript ?? "(none)"}`);
    return;
  }
  throw new Error("usage: prove.ts new <label> | check <bookingId>");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error((e as Error).message);
    process.exit(1);
  });
