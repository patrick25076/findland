import type { Metadata } from "next";
import { LiveScreen } from "@/app/live/live-screen";

export const metadata: Metadata = { title: "Findland live" };

export default function LivePage() {
  return <LiveScreen />;
}
