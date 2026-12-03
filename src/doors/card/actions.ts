"use server";

import { refresh } from "next/cache";
import { DoorSchema } from "@/contracts/door";
import { services } from "@/app/(owner)/services";

export async function removeListing(formData: FormData) {
  const { store } = await services();
  const door = await store.getDoor(String(formData.get("doorId")));
  if (!door || door.status === "off") return;
  await store.saveDoor(DoorSchema.parse({ ...door, status: "off" }));
  await store.log({ kind: "door", doorId: door.id, text: `${door.name} listing removed: door switched off` });
  refresh();
}
