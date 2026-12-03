// Proof for task call1: one real phone call for the demo business. Needs the voice service running with the
// Twilio values set (voice/README.md). The phone that rings is OWNER_TEST_PHONE, nothing else.
//   USE_REAL_VOICE=1 node --env-file-if-exists=.env.local --import tsx voice/call-proof.ts "<label>"
// It requests one booking on door-demo-business the way the live app does (the channel router, then the voice
// service at VOICE_AGENT_URL), waits for the call to end and prints the booking, the transcript and the
// wallet before and after.
//   ... voice/call-proof.ts reach call|link   sets how requests reach the demo business (same as the owner page)
import { createBookingFlow } from "@/flow/booking-flow";
import { chooseChannel } from "@/owner-channel/router/choose-channel";
import { getServices, isReal } from "@/services";

const DOOR_ID = "door-demo-business";
const WAIT_MS = 150_000;

async function main() {
  const label = process.argv[2] ?? "proof";
  const s = getServices();
  const door = await s.store.getDoor(DOOR_ID);
  if (!door) throw new Error(`${DOOR_ID} is not in the store`);
  if (label === "reach") {
    const reachBy = process.argv[3] === "link" ? "link" : "call";
    await s.store.saveDoor({ ...door, reachBy });
    await s.store.log({ kind: "door", doorId: DOOR_ID, text: `${door.name}: requests now reach the owner by ${reachBy}` });
    console.log(`reachBy is now ${reachBy}`);
    return;
  }
  const choice = chooseChannel(door);
  console.log(`router: ${choice.way} (${choice.reason}), voice agent ${isReal("channel") ? "on" : "off"}`);
  if (choice.way !== "call" || !isReal("channel")) throw new Error("this request would not be a phone call: stop");
  console.log(`wallet=${isReal("wallet") ? "real CREEM" : "fake"} store=${isReal("store") ? "real" : "fake"}`);
  const before = await s.wallet.balance(DOOR_ID);
  console.log(`wallet before: ${before.credits} credits, ${before.held} held`);

  const flow = createBookingFlow(s);
  const asked = await flow.request({
    doorId: DOOR_ID,
    what: "a leak repair",
    when: "2026-12-04T09:00:00+02:00",
    partySize: 2,
    guestName: `call1 proof (${label})`,
    idempotencyKey: `call1-proof-${Date.now()}`,
  });
  console.log(`booking ${asked.id} ${asked.status}${asked.refusedReason ? `: ${asked.refusedReason}` : ""}`);
  if (asked.status !== "sent_to_owner") return;

  const until = Date.now() + WAIT_MS;
  let b = asked;
  while (Date.now() < until && b.status === "sent_to_owner") {
    await new Promise((r) => setTimeout(r, 2000));
    b = (await s.store.getBooking(asked.id)) ?? b;
  }
  const after = await s.wallet.balance(DOOR_ID);
  console.log(`status: ${b.status}${b.refusedReason ? ` (${b.refusedReason})` : ""}`);
  if (b.ownerAnswer) {
    const a = b.ownerAnswer;
    console.log(`answer: ${a.kind}${a.otherTime ? ` at ${a.otherTime}` : ""}, read by ${a.readBy}`);
  }
  console.log(`transcript:\n${b.transcript ?? "(none)"}`);
  console.log(`wallet after: ${after.credits} credits, ${after.held} held`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
