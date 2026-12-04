import type { Metadata } from "next";
import { ShareScreen } from "@/app/live/share/[token]/share-screen";

export const metadata: Metadata = { title: "FindLand books for you: live view", robots: { index: false }, referrer: "no-referrer" };

export const instant = false;

// The read only view of a booking run for another screen or a projector: opened with a long random address that
// lasts 10 minutes. It shows a picture and a log, never a window one can click in. The page reads its own address.
export default function SharePage() {
  return <ShareScreen />;
}
