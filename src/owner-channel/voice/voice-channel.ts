import { z } from "zod";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import { sayWhen, spokenName } from "@/owner-channel/voice/call-script";

const TIMEOUT_MS = 10_000;
const CallStartedSchema = z.object({ ref: z.string(), url: z.string() });

// VOICE_ENGINE picks who makes the call. "basic" (default): voice/server.ts at VOICE_AGENT_URL, Twilio's own
// voice and speech recognition. "live": voice-live/ at VOICE_LIVE_URL, one speech to speech model on the line.
// "bridge": voice-bridge/ at VOICE_BRIDGE_URL, the team's own voice bridge with the same kind of model.
// All take the same POST /calls { door, booking } and write the answer onto the booking themselves.
type Engine = "basic" | "live" | "bridge";
const URL_NAME: Record<Engine, string> = {
  basic: "VOICE_AGENT_URL",
  live: "VOICE_LIVE_URL",
  bridge: "VOICE_BRIDGE_URL",
};

export function voiceEngine(): Engine {
  const asked = process.env.VOICE_ENGINE?.trim().toLowerCase();
  return asked === "live" || asked === "bridge" ? asked : "basic";
}

function voiceBaseUrl(): string {
  return process.env[URL_NAME[voiceEngine()]] ?? "";
}

// Asks the voice service to call the owner. Returns at once; the service writes the answer and the
// transcript onto the booking when the call ends.
export class VoiceOwnerChannel implements OwnerChannel {
  private baseUrl: string;

  constructor(baseUrl = voiceBaseUrl()) {
    if (!baseUrl) throw new Error(`${URL_NAME[voiceEngine()]} is not set`);
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  async send(door: Door, booking: Booking): Promise<{ ref: string }> {
    const started = performance.now();
    const ms = () => Math.round(performance.now() - started);
    try {
      const res = await fetch(`${this.baseUrl}/calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // `call` is optional for the service: the facts it says, ready to speak, so it can start dialling
        // without reading the booking from the store first. Same fields as voice-bridge/store.ts "get".
        body: JSON.stringify({
          door,
          booking,
          call: {
            ok: true,
            open: true,
            status: booking.status,
            doorId: door.id,
            business: spokenName(door),
            what: booking.request.what,
            partySize: booking.request.partySize,
            when: booking.request.when,
            whenSpoken: sayWhen(booking.request.when),
            guestName: booking.request.guestName,
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      const { ref } = CallStartedSchema.parse(await res.json());
      console.log(`[voice] start call ${booking.id} ${ms()}ms ok`);
      return { ref: `voice ${ref}` };
    } catch (err) {
      console.log(`[voice] start call ${booking.id} ${ms()}ms error ${(err as Error).message}`);
      throw err;
    }
  }
}
