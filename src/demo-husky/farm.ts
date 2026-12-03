import type { Door, Offer } from "@/contracts/door";

// Our third demo business: a husky farm whose only way in is the booking form on its own page.
// Run by the Findland team, never a real company. The id starts with door-demo.
export const HUSKY_DOOR_ID = "door-demo-husky";
export const HUSKY_NAME = "Hankikoira Husky Farm";
export const HUSKY_PATH = "/hankikoira-husky-farm";
// The page, and the one form on it a browser may fill. Same address as the allow-list in browser/boat/driver.ts.
export const HUSKY_URL = `https://findland.app${HUSKY_PATH}`;

// The page and the fallback profile read the same texts, so they cannot drift apart.
export const HUSKY_OFFERS: Offer[] = [
  { name: "Husky safari, 2 hours", price: "€95 per person" },
  { name: "Half-day husky safari, 4 hours, with lunch by the fire", price: "€179 per person" },
  { name: "Kennel visit, 1 hour", price: "€35 per person" },
];
export const HUSKY_HOURS = "Every day 8:00 to 18:00, from 1 December to 15 April";
export const HUSKY_WHERE = "Sinettä, 25 km north-west of Rovaniemi, 30 minutes by car from the town centre";
export const HUSKY_PAYMENT = "Pay on arrival at the farm, by card or cash. No deposit.";
export const HUSKY_CANCELLATION = "Free cancellation up to 24 hours before the start.";
export const HUSKY_BOOKING = "Book with the form on this page. We answer every request ourselves, usually within the hour.";

// A claimed business gets its 5 free bookings as credits: 5 bookings at 3 credits each.
export const HUSKY_FREE_CREDITS = 15;

/** The profile as the page states it. Used when Keenable cannot read the page, and for what the page cannot say. */
export function huskyDoorFixed(readAt = new Date().toISOString()): Door {
  const fact = (about: string, value: string) => ({ about, value, sourceUrl: HUSKY_URL, readAt });
  return {
    id: HUSKY_DOOR_ID,
    name: HUSKY_NAME,
    town: "Rovaniemi",
    website: HUSKY_URL,
    offers: HUSKY_OFFERS,
    hours: HUSKY_HOURS,
    bookingMethod: "form",
    status: "claimed",
    formOn: true,
    limits: { maxPartySize: 8, days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], fromHour: 8, toHour: 18 },
    feeLevel: "standard",
    creditsPerBooking: 3,
    feeReason: "Your offers are mostly around 95 euro, source: findland.app/hankikoira-husky-farm.",
    feeSourceUrl: HUSKY_URL,
    howToPay: { kind: "on_arrival", note: "card or cash" },
    facts: [
      fact("name", HUSKY_NAME),
      ...HUSKY_OFFERS.map((o) => fact("offer", `${o.name}, ${o.price}`)),
      fact("hours", HUSKY_HOURS),
      fact("area", HUSKY_WHERE),
      fact("bookingMethod", `form: ${HUSKY_BOOKING}`),
      fact("payment", HUSKY_PAYMENT),
      fact("cancellation", HUSKY_CANCELLATION),
    ],
  };
}
