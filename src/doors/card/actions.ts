"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { DoorSchema } from "@/contracts/door";
import { services } from "@/app/(owner)/services";
import { isDemoDoorId } from "@/claim/guard";
import { defaultCounter } from "@/safe/limits";
import { removalRefusal, removerOf } from "@/safety/removal-limit";
import { requireStageAction } from "@/safety/stage-gate";

export async function removeListing(formData: FormData) {
  const { store } = await services();
  const door = await store.getDoor(String(formData.get("doorId")));
  if (!door || door.status === "off") return;
  // sec1: a demo business belongs to the team, so only the team removes it. A real one can be removed by its
  // owner with no login, a few a day per address, so one script cannot switch off the town.
  if (isDemoDoorId(door.id)) await requireStageAction();
  else {
    const why = await removalRefusal(removerOf(await headers()), defaultCounter());
    if (why) {
      await store.log({ kind: "refusal", doorId: door.id, text: `Removal of ${door.name} refused: ${why}. The team removes it by hand if its owner asks.` });
      return;
    }
  }
  await store.saveDoor(DoorSchema.parse({ ...door, status: "off" }));
  await store.log({ kind: "door", doorId: door.id, text: `${door.name} listing removed: door switched off` });
  refresh();
}
