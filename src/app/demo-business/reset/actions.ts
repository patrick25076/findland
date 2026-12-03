"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { resetDemoDoor } from "@/keenable/monitor/demo-reset";

export async function resetWallet(formData: FormData) {
  const credits = z.coerce.number().int().min(0).max(300).parse(formData.get("credits"));
  const host = (await headers()).get("host") ?? "findland.app";
  await resetDemoDoor(`${host.startsWith("localhost") ? "http" : "https"}://${host}`, credits);
  refresh();
}
