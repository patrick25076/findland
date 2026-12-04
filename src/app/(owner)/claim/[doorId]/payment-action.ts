"use server";

import { refresh } from "next/cache";
import { DoorSchema } from "@/contracts/door";
import { howToPayFromText, howToPayView } from "@/payment/pay-block";
import { services } from "../../services";
import { requireStageAction } from "@/safety/stage-gate";

// The owner's one payment field: a link to their own payment page, "on arrival", or empty.
export async function savePayment(formData: FormData) {
  await requireStageAction();
  const { store } = await services();
  const door = await store.getDoor(String(formData.get("doorId")));
  if (!door || door.status === "unclaimed") return;
  const howToPay = howToPayFromText(String(formData.get("howToPay") ?? ""));
  if (howToPay === "bad_link") {
    await store.log({ kind: "door", doorId: door.id, text: `${door.name}: payment link not saved, it must be an https address` });
    refresh();
    return;
  }
  const next = DoorSchema.parse({ ...door, howToPay });
  await store.saveDoor(next);
  await store.log({ kind: "door", doorId: door.id, text: `${door.name} how the guest pays: ${howToPayView(next).text}` });
  refresh();
}
