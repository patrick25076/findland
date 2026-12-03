import { createBookingFlow } from "@/flow/booking-flow";
import { getServices } from "@/services";

export function liveServices() {
  const { store, wallet, channel, reader } = getServices();
  return { store, wallet, flow: createBookingFlow({ store, wallet, channel, reader }) };
}
