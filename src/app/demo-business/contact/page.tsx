import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Koski Plumbing",
  description: "Ask Koski Plumbing for a visit.",
};

const field = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  fontSize: 16,
  fontFamily: "inherit",
  marginTop: 4,
  border: "1px solid #8a8a8a",
  borderRadius: 4,
  background: "#fff",
  color: "#111",
} as const;
const label = { display: "block", marginTop: 14, fontSize: 15 };

export default function DemoBusinessContact() {
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "32px 24px", fontFamily: "Georgia, serif", lineHeight: 1.4, color: "#111" }}>
      <p style={{ margin: "0 0 12px", padding: "6px 10px", background: "#fff3c4", border: "1px solid #e0c060", fontSize: 14 }}>
        Findland demo business. Not a real company.
      </p>
      <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700 }}>Koski Plumbing</h1>
      <p style={{ marginTop: 6 }}>Ask for a visit. We answer within the hour.</p>

      <form method="post" action="/demo-business/contact/received">
        <label style={label}>
          Your name
          <input style={field} type="text" name="fullName" required />
        </label>
        <div style={{ display: "flex", gap: 16 }}>
          <label style={{ ...label, flex: 1 }}>
            Email (optional)
            <input style={field} type="email" name="email" />
          </label>
          <label style={{ ...label, flex: 1 }}>
            Phone (optional)
            <input style={field} type="tel" name="phone" />
          </label>
        </div>
        <label style={label}>
          What do you need?
          <input style={field} type="text" name="service" required />
        </label>
        <div style={{ display: "flex", gap: 16 }}>
          <label style={{ ...label, flex: 1 }}>
            Day
            <input style={field} type="date" name="visitDate" required />
          </label>
          <label style={{ ...label, flex: 1 }}>
            Time
            <input style={field} type="time" name="visitTime" required />
          </label>
          <label style={{ ...label, flex: 1 }}>
            People
            <input style={field} type="number" name="people" min={1} />
          </label>
        </div>
        <label style={label}>
          Message
          <textarea style={{ ...field, resize: "vertical" }} name="details" rows={4} />
        </label>
        <button type="submit" style={{ marginTop: 18, padding: "10px 22px", fontSize: 16, fontFamily: "inherit", cursor: "pointer", border: 0, borderRadius: 4, background: "#1f4e79", color: "#fff" }}>
          Send request
        </button>
      </form>

      <p style={{ marginTop: 28, fontSize: 13, color: "#666" }}>A demo business form run by the Findland team.</p>
    </main>
  );
}
