"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { DoorSchema, OwnerReachSchema, WeekdaySchema, type Door } from "@/contracts/door";
import type { WalletService } from "@/contracts/wallet-service";
import { creemWallet } from "@/creem/instance";
import { isDemoDoorId, mayClaim } from "@/claim/guard";
import { BASE_FEE, feeFor, FREE_BOOKINGS, lowered, PACK_SIZES, withFee } from "@/pricing/fee";
import { sharedStore } from "@/store/shared";
import { services } from "../../services";
import { requireStageAction } from "@/safety/stage-gate";

async function loadDoor(formData: FormData) {
  const { store } = await services();
  const door = await store.getDoor(String(formData.get("doorId")));
  if (!door) throw new Error("door not found");
  return door;
}

async function saveDoor(door: Door, text: string) {
  const { store } = await services();
  await store.saveDoor(DoorSchema.parse(door));
  await store.log({ kind: "door", doorId: door.id, text });
  refresh();
}

type FakeTopUp = WalletService & { topUp(doorId: string, credits: number): Promise<void> };
const isFake = (w: WalletService): w is FakeTopUp => "topUp" in w && typeof w.topUp === "function";

export async function claimDoor(formData: FormData) {
  const door = await loadDoor(formData);
  if (isDemoDoorId(door.id)) await requireStageAction();
  if (door.status !== "unclaimed") return;
  const { wallet, store } = await services();
  const allowed = await mayClaim(door, { code: String(formData.get("code") ?? "") }, sharedStore);
  if (!allowed.ok) {
    await store.log({ kind: "refusal", doorId: door.id, text: `Claim refused for ${door.name}: ${allowed.reason}` });
    redirect(`/claim/${encodeURIComponent(door.id)}?refused=1`);
  }
  // Every business pays the same fee now (3 euro, 2% up to 8 over 150, per booking); the level stays as a label.
  const fee = { ...feeFor(door), credits: BASE_FEE };
  // Credits first, so the door never opens with a wallet that cannot cover a booking.
  if (isFake(wallet)) {
    await wallet.topUp(door.id, FREE_BOOKINGS * fee.credits);
    await store.log({ kind: "wallet", doorId: door.id, text: `${FREE_BOOKINGS * fee.credits} free credits (fake wallet)` });
  } else {
    await creemWallet.grantFreeBookings(door.id, fee.credits);
  }
  await saveDoor(
    withFee({ ...door, status: "claimed" }, fee),
    `${door.name} claimed by its owner: ${fee.credits} euro per confirmed booking (${fee.level} level)`,
  );
}

export async function askLowerLevel(formData: FormData) {
  await requireStageAction();
  const door = await loadDoor(formData);
  if (door.status === "unclaimed") return;
  const next = lowered(door);
  if (!next) return;
  await saveDoor(next, `${door.name} moved to the ${next.feeLevel} level at the owner's request: ${next.creditsPerBooking} euro per confirmed booking`);
}

export async function setDoorOn(formData: FormData) {
  await requireStageAction();
  const door = await loadDoor(formData);
  if (door.status === "unclaimed") return;
  const on = formData.get("on") === "1";
  await saveDoor({ ...door, status: on ? "claimed" : "off" }, `${door.name} switched ${on ? "on" : "off"} by its owner`);
}

export async function saveSettings(formData: FormData) {
  await requireStageAction();
  const door = await loadDoor(formData);
  if (door.status === "unclaimed") return;
  const limits = {
    maxPartySize: Number(formData.get("maxPartySize")),
    days: WeekdaySchema.array().parse(formData.getAll("days")),
    fromHour: Number(formData.get("fromHour")),
    toHour: Number(formData.get("toHour")),
  };
  const reachBy = OwnerReachSchema.parse(formData.get("reachBy"));
  const ownerContact = String(formData.get("ownerContact") ?? "").trim() || undefined;
  const formOn = formData.get("formOn") === "on";
  await saveDoor(
    { ...door, limits, reachBy, ownerContact, formOn },
    `${door.name} limits: up to ${limits.maxPartySize} people, ${limits.days.join(" ")}, ${limits.fromHour}:00 to ${limits.toHour}:00, reach by ${reachBy}${formOn ? ", website form allowed" : ""}`,
  );
}

export async function topUp(formData: FormData) {
  await requireStageAction();
  const door = await loadDoor(formData);
  if (door.status === "unclaimed") return;
  const { wallet, store } = await services();
  const asked = Number(formData.get("pack"));
  const pack = PACK_SIZES.find((p) => p === asked) ?? PACK_SIZES[0];
  if (isFake(wallet)) {
    await wallet.topUp(door.id, pack);
    await store.log({ kind: "wallet", doorId: door.id, text: `Test top up: ${pack} credits added (fake wallet)` });
    refresh();
    return;
  }
  redirect(await wallet.topUpLink(door.id, pack));
}

export async function sendTestRequest(formData: FormData) {
  await requireStageAction();
  const door = await loadDoor(formData);
  if (door.status === "unclaimed") return;
  const { flow } = await services();
  const when = new Date(Date.now() + 24 * 3600_000);
  when.setUTCHours(7, 0, 0, 0);
  const booking = await flow.request({
    doorId: door.id,
    what: door.offers[0]?.name ?? "A visit",
    when: when.toISOString(),
    partySize: 2,
    guestName: "Test guest",
  });
  redirect(`/r/${booking.id}`);
}
