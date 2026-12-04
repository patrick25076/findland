import type { Metadata } from "next";
import { connection } from "next/server";
import { SessionScreen } from "@/app/live/session/session-screen";
import { requireStagePage } from "@/safety/stage-gate";

export const metadata: Metadata = { title: "FindLand: signed in browser", robots: { index: false } };

export const instant = false;

// Team only. The owner signs in to a marketplace by hand in a browser window we show here. We never see the password.
export default async function SessionPage() {
  await connection();
  await requireStagePage("/live/session");
  return <SessionScreen />;
}
