import type { Door } from "@/contracts/door";

export const FREE_BOOKINGS = 5;

// Free confirmed bookings a business still has. The counter runs while the profile is unclaimed.
// At claim the free bookings are given as credits (as before), so a claimed business pays from its wallet.
export function freeBookingsLeft(door: Pick<Door, "status" | "freeBookingsLeft">): number {
  if (door.status !== "unclaimed") return 0;
  return Math.max(0, Math.min(FREE_BOOKINGS, door.freeBookingsLeft ?? FREE_BOOKINGS));
}

export function claimUrl(door: Pick<Door, "id">, appUrl = process.env.APP_URL ?? "https://findland.app"): string {
  return `${appUrl.replace(/\/+$/, "")}/claim/${encodeURIComponent(door.id)}`;
}

// What the owner is told once the free bookings are used.
export function claimMessage(door: Pick<Door, "id">): string {
  return `You have received ${FREE_BOOKINGS} bookings through Findland; claim your profile and top up to keep receiving them: ${claimUrl(door)}`;
}

// The refusal an assistant can explain to its user.
export function heldReason(door: Pick<Door, "name">): string {
  return (
    `held: ${door.name} has used its ${FREE_BOOKINGS} free bookings through Findland and has not claimed its profile yet. ` +
    `The owner is asked to claim it and top up. Until then, contact the business directly.`
  );
}
