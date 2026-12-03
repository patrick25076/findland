import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import { outreachTarget } from "@/outreach/target";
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
    async send(real: Door, booking: Booking): Promise<{ ref: string }> {
      // The way is chosen from what was found for the business. What the channels get is the outreach
      // target: in demo mode that is the team's phone and form, never the business's own.
      const choice = chooseChannel(real, deps.options?.(real));
      const { door, redirected } = outreachTarget(real);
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
          redirected
            ? `Request for ${door.name} would go by ${choice.way}: ${choice.reason}. Demo mode: the Findland team answers on the confirm page, nothing is sent to ${door.name}`
            : `Request reaches ${door.name} by link: ${choice.reason}, but ${choice.way} is not running, so the confirm page is used`,
        );
        return link.send(door, booking);
      }

      // Not awaited before the send: the log line must not hold the call back.
      const logged = log(
        "owner",
        redirected
          ? `Request for ${door.name} goes by ${choice.way}: ${choice.reason}. Demo mode: ${
              choice.way === "call" ? "the call goes to the Findland team's phone" : choice.way === "form" ? "the form is the Findland demo form" : "the Findland team answers on the confirm page"
            }, nothing is sent to ${door.name}`
          : `Request reaches ${door.name} by ${choice.way}: ${choice.reason}`,
      );
      logged.catch(() => {});
      if (chosen === link) {
        await logged.catch(() => {});
        return link.send(door, booking);
      }
      try {
        const sent = await chosen.send(door, booking);
        await logged.catch(() => {});
        return sent;
      } catch (err) {
        await logged.catch(() => {});
        await log("error", `${choice.way} failed (${(err as Error).message}), confirm page used instead`);
        return link.send(door, booking);
      }
    },
  };
}
