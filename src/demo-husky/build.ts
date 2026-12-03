import { DoorSchema, type Door } from "@/contracts/door";
import { HUSKY_NAME, HUSKY_URL, huskyDoorFixed } from "@/demo-husky/farm";
import { HUSKY_INBOX_KEY } from "@/demo-husky/inbox";
import { KeenableDoorBuilder } from "@/doors/keenable-door-builder";
import { isReal } from "@/services";
import { sharedStore } from "@/store/shared";

/**
 * The farm's profile, built by the normal door builder: Keenable reads the farm's page like any other
 * site. What a page cannot say (our id, claimed, the form switch, limits, the fee, pay on arrival) is ours.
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
  const facts = [...read.facts.filter((f) => f.about !== "phone" && f.about !== "email"), ...fixed.facts.filter((f) => !found.has(f.about))];
  const door = DoorSchema.parse({
    ...fixed,
    name: read.name.includes("Hankikoira") ? read.name : HUSKY_NAME,
    offers: read.offers,
    hours: read.hours ?? fixed.hours,
    facts,
  });
  return { door, readBy: "keenable" };
}

export async function clearHuskyInbox(): Promise<void> {
  await sharedStore.setCached(HUSKY_INBOX_KEY, "[]", 60).catch(() => {});
}
