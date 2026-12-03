// Proof for task a4. Needs the voice service running (voice/README.md).
//   start: makes a claimed test door, requests 3 bookings through the voice channel, prints the call pages
//   check <id>...: prints each booking's status, the owner's answer and the saved transcript
import type { Door } from "@/contracts/door";
import { createBookingFlow } from "@/flow/booking-flow";
import { VoiceOwnerChannel } from "@/owner-channel/voice/voice-channel";
import { getServices } from "@/services";

const VOICE = process.env.VOICE_AGENT_URL ?? "http://localhost:8787";
const TEST_DOOR: Door = {
  id: "voice-test-a4",
  name: "Voice test plumbing (a4)",
  town: "Rovaniemi",
  offers: [{ name: "Leak repair" }],
  bookingMethod: "phone",
  status: "claimed",
  reachBy: "call",
  limits: { maxPartySize: 10, days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], fromHour: 0, toHour: 24 },
  facts: [],
};

async function main() {
  const s = getServices();
  const [mode, ...ids] = process.argv.slice(2);
  if (mode === "start") {
    await s.store.saveDoor(TEST_DOOR);
    const flow = createBookingFlow({ ...s, channel: new VoiceOwnerChannel(VOICE) });
    for (const say of ["yes", "no", "11 instead"]) {
      const b = await flow.request({
        doorId: TEST_DOOR.id,
        what: "Fix a leaking pipe under the kitchen sink",
        when: "2026-12-04T09:00:00+02:00",
        partySize: 1,
        guestName: `a4 proof (${say})`,
        idempotencyKey: `a4-proof-${Date.now()}-${say}`,
      });
      console.log(`${say.padEnd(11)} ${b.id} ${b.status} ${VOICE}/call/${b.id}`);
    }
    return;
  }
  for (const id of ids) {
    const b = await s.store.getBooking(id);
    console.log(`\n${id}: ${b?.status} answer=${JSON.stringify(b?.ownerAnswer)}\n${b?.transcript ?? "(no transcript)"}`);
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
