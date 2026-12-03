import type { Metadata } from "next";
import { AURORA_HOURS, AURORA_NAME, AURORA_OFFERS } from "@/demo-aurora/door";

export const metadata: Metadata = {
  title: `${AURORA_NAME}, Rovaniemi: northern lights tours`,
  description: "Small group northern lights tours from Rovaniemi. Evening tours leave at 21:00, every day in winter.",
};

const row = { padding: "10px 0", borderBottom: "1px solid #e4e7ec" } as const;

export default function KuuraAuroraTours() {
  return (
    <main style={{ fontFamily: "Georgia, serif", lineHeight: 1.6, color: "#16202c", background: "#fff", minHeight: "100vh" }}>
      <header
        style={{
          background: "linear-gradient(180deg, #071421 0%, #12394a 70%, #1f6b5c 100%)",
          color: "#f2f7f6",
          padding: "72px 24px 56px",
        }}
      >
        <div style={{ maxWidth: 680, margin: "0 auto" }}>
          <p style={{ margin: 0, letterSpacing: 3, fontSize: 13, textTransform: "uppercase", opacity: 0.8 }}>
            Rovaniemi, Lapland
          </p>
          <h1 style={{ margin: "8px 0 12px", fontSize: 44, lineHeight: 1.1 }}>{AURORA_NAME}</h1>
          <p style={{ margin: 0, fontSize: 20, maxWidth: 520 }}>
            Small groups, warm overalls, hot berry juice and a guide who knows where the sky is clear tonight.
          </p>
        </div>
      </header>

      <div style={{ maxWidth: 680, margin: "0 auto", padding: "32px 24px 48px" }}>
        <p>
          We drive out of the town lights every evening, up to 8 guests in one minibus. Your guide follows the
          cloud and aurora forecast and picks the place: a frozen lake, a hilltop or the river bank. Overalls,
          boots and a campfire snack are included on every tour.
        </p>

        <h2 style={{ fontSize: 24, marginTop: 32 }}>Tours and prices</h2>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <tbody>
            {AURORA_OFFERS.map((o) => (
              <tr key={o.name}>
                <td style={row}>{o.name}</td>
                <td style={{ ...row, textAlign: "right", whiteSpace: "nowrap", fontWeight: 600 }}>{o.price}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 style={{ fontSize: 24, marginTop: 32 }}>Opening hours</h2>
        <p>{AURORA_HOURS}. Evening tours leave at 21:00 from the town centre, pick-up at your hotel on request.</p>

        <h2 style={{ fontSize: 24, marginTop: 32 }}>Booking</h2>
        <p>
          We take bookings by phone and confirm each one ourselves, usually within a few minutes. Groups of up to
          8. Questions by email: bookings@findland.app
        </p>

        <p style={{ marginTop: 56, fontSize: 13, color: "#667085" }}>
          {AURORA_NAME} is run by the Findland team for demonstrations. It is not a real tour company.
        </p>
      </div>
    </main>
  );
}
