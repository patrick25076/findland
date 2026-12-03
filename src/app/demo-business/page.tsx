import type { Metadata } from "next";
import { connection } from "next/server";
import { getDemoPrice } from "@/keenable/monitor/demo-price";

export const metadata: Metadata = {
  title: "Koski Plumbing, Rovaniemi",
  description: "Plumber in Rovaniemi. Leak repair and drain cleaning. Book by email.",
};

// Blocking render: a crawler must get the price in the first HTML, not a streamed placeholder.
export const instant = false;

export default async function DemoBusiness() {
  await connection();
  const price = await getDemoPrice();
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "48px 24px", fontFamily: "Georgia, serif", lineHeight: 1.6 }}>
      <h1>Koski Plumbing</h1>
      <p>Plumber in Rovaniemi since 1998. We fix leaks and blocked drains in homes and small shops.</p>

      <h2>Services and prices</h2>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ padding: "6px 0" }}>Leak repair, call-out</td>
            <td style={{ padding: "6px 0", textAlign: "right" }}>€{price}</td>
          </tr>
          <tr>
            <td style={{ padding: "6px 0" }}>Drain cleaning</td>
            <td style={{ padding: "6px 0", textAlign: "right" }}>€120</td>
          </tr>
        </tbody>
      </table>

      <h2>Opening hours</h2>
      <p>Mon to Fri 8:00 to 17:00</p>

      <h2>Booking</h2>
      <p>Book by email, we answer within the hour: bookings@findland.app</p>

      <p style={{ marginTop: 48, fontSize: 13, color: "#666" }}>
        A demo business page run by the Findland team, so the price can change live.
      </p>
    </main>
  );
}
