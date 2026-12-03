import type { Door, Offer } from "@/contracts/door";

// Our demo tour company for the northern lights booking on stage. Run by the Findland team, never a real
// company. The id starts with door-demo, so it is claimed with one press and its calls ring only OWNER_TEST_PHONE.
export const AURORA_DOOR_ID = "door-demo-aurora";
export const AURORA_NAME = "Kuura Aurora Tours";
export const AURORA_URL = "https://findland.app/kuura-aurora-tours";
export const AURORA_HOURS = "Every day 7:00 to 24:00";
// A demo payment link: a page of ours that says where the business's own payment page would open.
export const AURORA_PAY_URL = "https://findland.app/kuura-aurora-tours/pay";

// The page and the door read the same list, so they cannot drift apart.
export const AURORA_OFFERS: Offer[] = [
  { name: "Northern lights evening tour by minibus, 3 hours, per person", price: "€89" },
  { name: "Aurora snowshoe walk with campfire, 3 hours, per person", price: "€109" },
  { name: "Northern lights photography tour, small group, 4 hours, per person", price: "€149" },
  { name: "Private aurora tour, up to 4 people, 4 hours", price: "€520" },
];

export function auroraDoor(readAt = new Date().toISOString()): Door {
  const fact = (about: string, value: string) => ({ about, value, sourceUrl: AURORA_URL, readAt });
  return {
    id: AURORA_DOOR_ID,
    name: AURORA_NAME,
    town: "Rovaniemi",
    website: AURORA_URL,
    offers: AURORA_OFFERS,
    hours: AURORA_HOURS,
    email: "bookings@findland.app",
    bookingMethod: "phone",
    status: "claimed",
    reachBy: "call",
    limits: { maxPartySize: 8, days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], fromHour: 7, toHour: 24 },
    feeLevel: "standard",
    creditsPerBooking: 3,
    feeReason: "Your offers are mostly around 129 euro, source: findland.app/kuura-aurora-tours.",
    feeSourceUrl: AURORA_URL,
    howToPay: { kind: "payment_link", url: AURORA_PAY_URL },
    facts: [
      fact("name", AURORA_NAME),
      ...AURORA_OFFERS.map((o) => fact("offer", `${o.name}, ${o.price}`)),
      fact("hours", `${AURORA_HOURS}. Evening tours leave at 21:00 from the town centre.`),
      fact("bookingMethod", "phone: we take bookings by phone and confirm each one ourselves"),
      fact("email", "bookings@findland.app"),
    ],
  };
}
