import type { Door, Offer } from "@/contracts/door";

// The main demo business: a husky farm. Requests reach it by phone call (the default, it rings only
// OWNER_TEST_PHONE) or through the booking form on its own page, when the presenter flips the switch.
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
// What kind of business it is, in the words guests search with. The connector matches a search against
// the name, the offers and this line, so "dog sledding" and "sled dogs" find the farm too.
export const HUSKY_KIND = "husky farm: husky safaris, dog sledding with sled dogs";
export const HUSKY_HOURS = "Every day 8:00 to 18:00, from 1 December to 15 April";
export const HUSKY_WHERE = "Sinettä, 25 km north-west of Rovaniemi, 30 minutes by car from the town centre";
export const HUSKY_PAYMENT = "Pay on arrival at the farm, by card or cash. No deposit.";
export const HUSKY_CANCELLATION = "Free cancellation up to 24 hours before the start.";
export const HUSKY_BOOKING = "Book by phone or with the form on this page. We answer every request ourselves, usually within the hour.";

// A claimed business gets its 5 free bookings as credits: 5 bookings at 3 credits each.
export const HUSKY_FREE_CREDITS = 15;
// What every reset sets when no number is given.
export const HUSKY_RESET_CREDITS = 30;

export type HuskyReach = "call" | "form";

// The router sends by call when the owner chose call, and by form only for a form business with the
// switch on and no call chosen. So the two ways differ in exactly these fields.
export function withHuskyReach(door: Door, reach: HuskyReach): Door {
  const facts = door.facts.map((f) =>
    f.about === "bookingMethod" ? { ...f, value: `${reach === "call" ? "phone" : "form"}: ${HUSKY_BOOKING}` } : f,
  );
  const { reachBy: _, ...rest } = door;
  return reach === "call"
    ? { ...rest, facts, bookingMethod: "phone", reachBy: "call", formOn: true }
    : { ...rest, facts, bookingMethod: "form", formOn: true };
}

export function huskyReachOf(door: Pick<Door, "reachBy">): HuskyReach {
  return door.reachBy === "call" ? "call" : "form";
}

/** The profile as the page states it. Used when Keenable cannot read the page, and for what the page cannot say. */
export function huskyDoorFixed(readAt = new Date().toISOString(), reach: HuskyReach = "call"): Door {
  const fact = (about: string, value: string) => ({ about, value, sourceUrl: HUSKY_URL, readAt });
  return withHuskyReach({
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
  }, reach);
}
