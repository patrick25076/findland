"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { setHuskyReach } from "@/demo-husky/build";
import { DEMO_DOOR_IDS, resetDemoDoor } from "@/keenable/monitor/demo-reset";

export async function resetWallet(formData: FormData) {
  const credits = z.coerce.number().int().min(0).max(300).parse(formData.get("credits"));
  const doorId = z.enum(DEMO_DOOR_IDS).default("door-demo-business").parse(formData.get("doorId") ?? undefined);
  const host = (await headers()).get("host") ?? "findland.app";
  await resetDemoDoor(`${host.startsWith("localhost") ? "http" : "https"}://${host}`, credits, doorId);
  refresh();
}

export async function setFarmReach(formData: FormData) {
  await setHuskyReach(z.enum(["call", "form"]).parse(formData.get("reach")));
  refresh();
}
