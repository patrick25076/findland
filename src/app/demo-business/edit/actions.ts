"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { setDemoPrice } from "@/keenable/monitor/demo-price";
import { requireStageAction } from "@/safety/stage-gate";

export async function changePrice(formData: FormData) {
  await requireStageAction();
  const price = z.coerce.number().int().min(1).max(9999).parse(formData.get("price"));
  await setDemoPrice(price);
  refresh();
}
