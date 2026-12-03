import type { Metadata } from "next";
import { AURORA_NAME } from "@/demo-aurora/door";

export const metadata: Metadata = {
  title: `Pay ${AURORA_NAME}`,
  description: "A demonstration of where a business's own payment page opens. Findland does not process guest payments.",
  robots: { index: false },
};

// Where the demo business's "own payment link" leads. Nothing can be paid here.
export default function AuroraPay() {
  return (
    <main style={{ fontFamily: "Georgia, serif", lineHeight: 1.6, color: "#16202c", background: "#fff", minHeight: "100vh" }}>
      <div style={{ maxWidth: 620, margin: "0 auto", padding: "72px 24px" }}>
        <p style={{ margin: 0, letterSpacing: 3, fontSize: 13, textTransform: "uppercase", color: "#1f6b5c" }}>
          {AURORA_NAME}
        </p>
        <h1 style={{ margin: "8px 0 16px", fontSize: 36, lineHeight: 1.15 }}>
          This is where the business&apos;s own payment page would open
        </h1>
        <p style={{ fontSize: 20 }}>Findland does not process guest payments.</p>
        <p>
          A real business pastes its own link here when it claims its profile: its bank&apos;s payment page,
          MobilePay or an invoice link. The guest pays the business there, the same way as any other customer.
          Nothing can be paid on this page.
        </p>
        <p style={{ marginTop: 56, fontSize: 13, color: "#667085" }}>
          {AURORA_NAME} is run by the Findland team for demonstrations. It is not a real tour company.{" "}
          <a href="/kuura-aurora-tours" style={{ color: "#12394a" }}>
            Back to the tours
          </a>
        </p>
      </div>
    </main>
  );
}
