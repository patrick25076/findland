import type { Door } from "@/contracts/door";

// Our second demo business: its only way in is the web form on our own site. Never a real company.
export const DEMO_FORM_DOOR_ID = "door-demo-form";
// The one form a browser may fill. Same address as the allowlist in browser/boat/driver.ts.
export const DEMO_FORM_URL = "https://findland.app/demo-business/contact";

export function demoFormDoor(readAt = new Date().toISOString()): Door {
  const fact = (about: string, value: string) => ({ about, value, sourceUrl: DEMO_FORM_URL, readAt });
  return {
    id: DEMO_FORM_DOOR_ID,
    name: "Koski Sauna Repair (Findland demo business)",
    town: "Rovaniemi",
    website: DEMO_FORM_URL,
    offers: [{ name: "Sauna stove repair" }, { name: "Sauna heater check" }],
    hours: "Every day 7:00 to 20:00",
    bookingMethod: "form",
    status: "claimed",
    formOn: true,
    limits: { maxPartySize: 8, days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], fromHour: 7, toHour: 20 },
    creditsPerBooking: 3,
    feeLevel: "small",
    feeReason: "Demo business: fixed at 3 credits per confirmed booking",
    facts: [
      fact("bookingMethod", "form: ask for a visit with the contact form"),
      fact("offer", "Sauna stove repair"),
      fact("offer", "Sauna heater check"),
      fact("hours", "Every day 7:00 to 20:00"),
    ],
  };
}
