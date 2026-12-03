import { fakes } from "@/fakes/instances";
import { createBookingFlow } from "@/flow/booking-flow";

// Swap to getServices() from @/services once task a5 lands on main.
export function liveServices() {
  const { store, wallet, channel, reader } = fakes;
  return { store, wallet, flow: createBookingFlow({ store, wallet, channel, reader }) };
}
