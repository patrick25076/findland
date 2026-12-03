import { DoorSchema, type Door, type Offer } from "@/contracts/door";
import { HUSKY_DOOR_ID, HUSKY_NAME, HUSKY_URL, huskyDoorFixed, withHuskyReach, type HuskyReach } from "@/demo-husky/farm";
import { HUSKY_INBOX_KEY } from "@/demo-husky/inbox";
import { KeenableDoorBuilder } from "@/doors/keenable-door-builder";
import { getServices, isReal } from "@/services";
import { sharedStore } from "@/store/shared";

/**
 * The farm's profile, built by the normal door builder: Keenable reads the farm's page like any other
 * site. What a page cannot say (our id, claimed, reached by call, limits, the fee, pay on arrival) is ours.
 * Page not readable: the same texts the page shows are used, and the log line says so.
 */
export async function buildHuskyDoor(): Promise<{ door: Door; readBy: "keenable" | "fixed" }> {
  const fixed = huskyDoorFixed();
  let read: Door | null = null;
  if (isReal("doorBuilder")) {
    read = await new KeenableDoorBuilder().buildFromPage(HUSKY_URL).catch((e: unknown) => {
      console.log(`[husky] page not read by Keenable: ${(e as Error).message}`);
      return null;
    });
  }
  if (!read || read.offers.length === 0) return { door: DoorSchema.parse(fixed), readBy: "fixed" };

  // A fact the reader did not return is filled from the page's own text, so the profile always has it.
  const found = new Set(read.facts.map((f) => f.about));
  const ours = new Set(["phone", "email", "bookingMethod"]);
  found.delete("bookingMethod");
  const facts = [...read.facts.filter((f) => !ours.has(f.about)), ...fixed.facts.filter((f) => !found.has(f.about))];
  const door = DoorSchema.parse({
    ...fixed,
    name: read.name.includes("Hankikoira") ? read.name : HUSKY_NAME,
    offers: twoHourSafariFirst(read.offers.map((o) => withEuro(o, fixed.offers))),
    hours: read.hours ?? fixed.hours,
    facts,
  });
  return { door, readBy: "keenable" };
}

// The reader sometimes returns "95 per person" without the euro sign the page prints. A price without a
// currency cannot be multiplied into a total, so the page's own price text is used for the same offer.
export function withEuro(offer: Offer, onPage: Offer[]): Offer {
  if (offer.price && /€|eur/i.test(offer.price)) return offer;
  const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const same = onPage.find((p) => key(p.name) === key(offer.name));
  if (same?.price) return { ...offer, price: same.price };
  const bare = offer.price?.trim();
  return bare && /^\d/.test(bare) ? { ...offer, price: `€${bare}` } : offer;
}

// The 2 hour safari is the offer the stage booking asks for, so it leads the list whatever order the page was read in.
export function twoHourSafariFirst(offers: Offer[]): Offer[] {
  const lead = (o: Offer) => /safari/i.test(o.name) && /\b2\s*(h|hours?)\b/i.test(o.name) && !/half/i.test(o.name);
  return [...offers.filter(lead), ...offers.filter((o) => !lead(o))];
}

/** The presenter's switch: the same farm reached by phone call or through its own web form. Nothing else changes. */
export async function setHuskyReach(reach: HuskyReach): Promise<Door | null> {
  const { store } = getServices();
  const door = await store.getDoor(HUSKY_DOOR_ID);
  if (!door) return null;
  const next = DoorSchema.parse(withHuskyReach(door, reach));
  await store.saveDoor(next);
  await store.log({
    kind: "door",
    doorId: HUSKY_DOOR_ID,
    text: `${next.name}: requests now reach it by ${reach === "call" ? "phone call" : "its own web form"}`,
  });
  return next;
}

export async function clearHuskyInbox(): Promise<void> {
  await sharedStore.setCached(HUSKY_INBOX_KEY, "[]", 60).catch(() => {});
}
