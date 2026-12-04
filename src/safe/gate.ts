import type { OwnerChannel } from "@/contracts/owner-channel";
import { isOurs } from "@/outreach/mode";
import { stageCallsOn } from "./stage-calls";

// THE HARD BLOCK. Every channel that reaches outside (phone call, form fill, email) is wrapped in this.
// A real business is never contacted, whatever the mode and whoever asks. The team's own demo businesses
// can be called only while "stage calls" is on. A blocked send throws, so the router falls back to the
// confirm page on findland.app, which sends nothing to anyone.
export function gated(
  way: "call" | "form" | "email",
  channel: OwnerChannel,
  stageOn: () => Promise<boolean> = () => stageCallsOn(),
): OwnerChannel {
  return {
    async send(door, booking) {
      if (!isOurs(door)) {
        console.log(`gate ${way} blocked: ${door.id} is a real business`);
        throw new Error(`blocked: Findland does not contact real businesses, no ${way} was started`);
      }
      if (way === "call" && !(await stageOn())) {
        console.log(`gate call blocked: stage calls are off (${door.id})`);
        throw new Error("blocked: stage calls are off, no call was started");
      }
      if (way !== "call") return channel.send(door, booking);
      // The only number a call may carry is the team's own test phone.
      const teamPhone = process.env.OWNER_TEST_PHONE?.trim() || undefined;
      return channel.send({ ...door, phone: teamPhone, ownerContact: undefined, email: undefined }, booking);
    },
  };
}
