import type { Metadata } from "next";
import { connection } from "next/server";
import { WarmSwitch } from "@/app/live/warm/warm-switch";
import { requireStagePage } from "@/safety/stage-gate";

export const metadata: Metadata = { title: "FindLand: keep a browser ready", robots: { index: false } };

export const instant = false;

// Team only. Before the pitch: press once, and the cloud browser for booking runs starts in a few seconds.
export default async function WarmPage() {
  await connection();
  await requireStagePage("/live/warm");
  return <WarmSwitch />;
}
