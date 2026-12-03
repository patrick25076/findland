import type { Door } from "@/contracts/door";
import { isRedirected } from "@/outreach/mode";

// The one form a browser may fill. Same address as DEMO_FORM_URL in src/owner-channel/form/demo-form-door.ts.
export const TEAM_FORM_URL = "https://findland.app/demo-business/contact";

export type OutreachTarget = { door: Door; redirected: boolean };

// The door a channel is allowed to see. In demo mode a real business's own contact details never leave
// this function: the phone becomes OWNER_TEST_PHONE, the form becomes our own demo form, and the email,
// the owner contact, the hours and the facts (which hold the real numbers and pages) are removed.
export function outreachTarget(door: Door): OutreachTarget {
  if (!isRedirected(door)) return { door, redirected: false };
  const teamPhone = process.env.OWNER_TEST_PHONE?.trim() || undefined;
  return {
    redirected: true,
    door: {
      id: door.id,
      name: door.name,
      town: door.town,
      website: TEAM_FORM_URL,
      offers: door.offers.map((o) => ({ name: o.name })),
      phone: teamPhone,
      bookingMethod: door.bookingMethod,
      status: door.status,
      limits: door.limits,
      reachBy: door.reachBy,
      creditsPerBooking: door.creditsPerBooking,
      freeBookingsLeft: door.freeBookingsLeft,
      facts: [],
    },
  };
}
