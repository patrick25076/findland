import type { OwnerChannel } from "@/contracts/owner-channel";
import { VoiceOwnerChannel } from "@/owner-channel/voice/voice-channel";

export function realVoice(): OwnerChannel {
  return new VoiceOwnerChannel();
}
