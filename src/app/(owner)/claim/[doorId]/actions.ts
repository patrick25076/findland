"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { DoorSchema, OwnerReachSchema, WeekdaySchema, type Door } from "@/contracts/door";
import { services } from "../../services";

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

export async function claimDoor(formData: FormData) {
  const door = await loadDoor(formData);
  if (door.status !== "unclaimed") return;
  await saveDoor({ ...door, status: "claimed" }, `${door.name} claimed by its owner`);
}

export async function setDoorOn(formData: FormData) {
  const door = await loadDoor(formData);
  if (door.status === "unclaimed") return;
  const on = formData.get("on") === "1";
  await saveDoor({ ...door, status: on ? "claimed" : "off" }, `${door.name} switched ${on ? "on" : "off"} by its owner`);
}

export async function saveSettings(formData: FormData) {
  const door = await loadDoor(formData);
  const limits = {
    maxPartySize: Number(formData.get("maxPartySize")),
    days: WeekdaySchema.array().parse(formData.getAll("days")),
    fromHour: Number(formData.get("fromHour")),
    toHour: Number(formData.get("toHour")),
  };
  const reachBy = OwnerReachSchema.parse(formData.get("reachBy"));
  const ownerContact = String(formData.get("ownerContact") ?? "").trim() || undefined;
  await saveDoor(
    { ...door, limits, reachBy, ownerContact },
    `${door.name} limits: up to ${limits.maxPartySize} people, ${limits.days.join(" ")}, ${limits.fromHour}:00 to ${limits.toHour}:00, reach by ${reachBy}`,
  );
}

export async function topUp(formData: FormData) {
  const door = await loadDoor(formData);
  const { wallet, store } = await services();
  if ("topUp" in wallet && typeof wallet.topUp === "function") {
    await wallet.topUp(door.id, 5);
    await store.log({ kind: "wallet", doorId: door.id, text: "Test top up: 5 credits added (fake wallet)" });
    refresh();
    return;
  }
  redirect(await wallet.topUpLink(door.id));
}

export async function sendTestRequest(formData: FormData) {
  const door = await loadDoor(formData);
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
