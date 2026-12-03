import type { OwnerChannel } from "@/contracts/owner-channel";
import { notBuilt } from "@/services/guard";

// Task a4 replaces this body with the voice agent channel.
export function realVoice(): OwnerChannel {
  return notBuilt("USE_REAL_VOICE", "a4-voice-call");
}
