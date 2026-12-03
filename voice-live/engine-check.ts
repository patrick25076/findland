// Shows that the app's call channel reaches the live service when VOICE_ENGINE=live. Rings nothing: it sends
// a booking id that does not exist, so the live service must answer "no open booking with this id".
//   node --import tsx voice-live/engine-check.ts
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import { VoiceOwnerChannel, voiceEngine } from "@/owner-channel/voice/voice-channel";

process.env.VOICE_ENGINE = "live";
process.env.VOICE_LIVE_URL ??= "https://talk.findland.app";

new VoiceOwnerChannel()
  .send({ id: "door-none" } as Door, { id: "no-such-booking" } as Booking)
  .then(
    (r) => console.log(`engine=${voiceEngine()} sent ${r.ref}`),
    (e) => console.log(`engine=${voiceEngine()} answered: ${(e as Error).message}`),
  );
