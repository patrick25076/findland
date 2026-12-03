import { z } from "zod";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";

const TIMEOUT_MS = 10_000;
const CallStartedSchema = z.object({ ref: z.string(), url: z.string() });

// VOICE_ENGINE picks who makes the call. "basic" (default): voice/server.ts at VOICE_AGENT_URL, Twilio's own
// voice and speech recognition. "live": voice-live/ at VOICE_LIVE_URL, one speech to speech model on the line.
// Both take the same POST /calls { door, booking } and write the answer onto the booking themselves.
export function voiceEngine(): "live" | "basic" {
  return process.env.VOICE_ENGINE?.trim().toLowerCase() === "live" ? "live" : "basic";
}

function voiceBaseUrl(): string {
  return (voiceEngine() === "live" ? process.env.VOICE_LIVE_URL : process.env.VOICE_AGENT_URL) ?? "";
}

// Asks the voice service to call the owner. Returns at once; the service writes the answer and the
// transcript onto the booking when the call ends.
export class VoiceOwnerChannel implements OwnerChannel {
  private baseUrl: string;

  constructor(baseUrl = voiceBaseUrl()) {
    if (!baseUrl) throw new Error(`${voiceEngine() === "live" ? "VOICE_LIVE_URL" : "VOICE_AGENT_URL"} is not set`);
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  async send(door: Door, booking: Booking): Promise<{ ref: string }> {
    const started = performance.now();
    const ms = () => Math.round(performance.now() - started);
    try {
      const res = await fetch(`${this.baseUrl}/calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ door, booking }),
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
