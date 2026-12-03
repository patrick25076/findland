import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import { chooseChannel, type ChooseOptions } from "./choose-channel";

export type RoutedChannelDeps = {
  store: Pick<Store, "log">;
  link: OwnerChannel;
  call?: OwnerChannel;
  // The browser form channel from src/owner-channel/form (task cu1). Passed in, never rebuilt here.
  form?: OwnerChannel;
  options?: (door: Door) => ChooseOptions;
};

// One OwnerChannel that picks link, call or form per door, logs why, and falls back to the confirm link.
export function createRoutedChannel(deps: RoutedChannelDeps): OwnerChannel {
  const { store, link } = deps;

  return {
    async send(door: Door, booking: Booking): Promise<{ ref: string }> {
      const choice = chooseChannel(door, deps.options?.(door));
      const log = (kind: "owner" | "error", text: string) =>
        store.log({ kind, doorId: door.id, bookingId: booking.id, text });

      if (choice.way === "none") {
        await log("owner", `Nothing sent to ${door.name}: ${choice.reason}`);
        throw new Error(`nothing sent: ${choice.reason}`);
      }

      const chosen = choice.way === "link" ? link : deps[choice.way];
      if (!chosen) {
        await log(
          "owner",
          `Request reaches ${door.name} by link: ${choice.reason}, but ${choice.way} is not running, so the confirm page is used`,
        );
        return link.send(door, booking);
      }

      await log("owner", `Request reaches ${door.name} by ${choice.way}: ${choice.reason}`);
      if (chosen === link) return link.send(door, booking);
      try {
        return await chosen.send(door, booking);
      } catch (err) {
        await log("error", `${choice.way} failed (${(err as Error).message}), confirm page used instead`);
        return link.send(door, booking);
      }
    },
  };
}
