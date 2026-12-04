import type { Metadata } from "next";
import { RunScreen } from "@/app/live/run/run-screen";

export const metadata: Metadata = { title: "FindLand books for you: live", robots: { index: false } };

// The watch page of one booking run: /live/run?id=run_... (or ?id=last for the last run that reached the stop).
export default function RunPage() {
  return <RunScreen />;
}
