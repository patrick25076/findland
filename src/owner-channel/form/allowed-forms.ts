import type { Booking } from "@/contracts/booking";
import { HUSKY_DOOR_ID, HUSKY_URL } from "@/demo-husky/farm";
import { isOurs } from "@/outreach/mode";
import { DEMO_FORM_DOOR_ID, DEMO_FORM_URL } from "@/owner-channel/form/demo-form-door";

// Every form a browser may fill, by door. All are our own pages on findland.app, never a real business's.
// The same addresses are on the allow-list in browser/boat/driver.ts.
const OWN_FORMS: Record<string, string> = {
  [DEMO_FORM_DOOR_ID]: DEMO_FORM_URL,
  [HUSKY_DOOR_ID]: HUSKY_URL,
};

/** The form to fill for this booking, or null when no browser may be used for it. */
export function formFor(booking: Pick<Booking, "doorId" | "demoMode">): string | null {
  // safe1, 4 December: no browser is started for a request about a real business, also not on our own form.
  if (!isOurs({ id: booking.doorId })) return null;
  if (booking.demoMode === true) return DEMO_FORM_URL;
  return OWN_FORMS[booking.doorId] ?? null;
}
