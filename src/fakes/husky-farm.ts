import { DoorSchema, type Door } from "@/contracts/door";

const site = "https://northwind-huskies.example";
const readAt = "2026-12-03T08:00:00.000Z";

export const HUSKY_FARM_ID = "door-northwind-huskies";

export const huskyFarm: Door = DoorSchema.parse({
  id: HUSKY_FARM_ID,
  name: "Northwind Husky Farm",
  town: "Rovaniemi",
  website: site,
  offers: [
    { name: "Husky safari, 2 hours", price: "€145 per adult" },
    { name: "Kennel visit with puppies", price: "€45 per adult" },
  ],
  hours: "Daily 9:00 to 17:00, December to March",
  phone: "+358 40 000 0000",
  email: "bookings@northwind-huskies.example",
  bookingMethod: "phone",
  status: "claimed",
  limits: { maxPartySize: 6, days: ["mon", "tue", "wed", "thu", "fri", "sat"], fromHour: 9, toHour: 17 },
  reachBy: "link",
  ownerContact: "+358 40 000 0000",
  facts: [
    { about: "offer", value: "Husky safari, 2 hours, €145 per adult", sourceUrl: `${site}/safaris`, readAt },
    { about: "offer", value: "Kennel visit with puppies, €45 per adult", sourceUrl: `${site}/safaris`, readAt },
    { about: "hours", value: "Daily 9:00 to 17:00, December to March", sourceUrl: `${site}/contact`, readAt },
    { about: "phone", value: "+358 40 000 0000", sourceUrl: `${site}/contact`, readAt },
    { about: "email", value: "bookings@northwind-huskies.example", sourceUrl: `${site}/contact`, readAt },
    { about: "bookingMethod", value: "Call us to book your safari", sourceUrl: `${site}/safaris`, readAt },
  ],
});
