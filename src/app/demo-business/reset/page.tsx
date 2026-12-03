import type { Metadata } from "next";
import { connection } from "next/server";
import { AURORA_DOOR_ID, AURORA_NAME } from "@/demo-aurora/door";
import { HUSKY_DOOR_ID, HUSKY_FREE_CREDITS, HUSKY_NAME, HUSKY_PATH, huskyReachOf } from "@/demo-husky/farm";
import { DEMO_DOOR_ID } from "@/keenable/monitor/demo-price";
import { DEMO_FORM_DOOR_ID } from "@/owner-channel/form/demo-form-door";
import { creditsFor, feeFor } from "@/pricing/fee";
import { getServices } from "@/services";
import { resetWallet, setFarmReach } from "./actions";

export const metadata: Metadata = { title: "Reset the demo business", robots: { index: false } };

export const instant = false;

const button = { padding: "14px 20px", fontSize: 18, cursor: "pointer" } as const;

// One switch for the farm: the same business reached by phone call or through its own web form.
async function FarmReach() {
  const door = await getServices().store.getDoor(HUSKY_DOOR_ID);
  if (!door) return null;
  const now = huskyReachOf(door);
  const pick = (reach: "call" | "form", label: string) => (
    <button
      name="reach"
      value={reach}
      data-testid={`reach-${reach}`}
      aria-pressed={now === reach}
      style={{ ...button, fontWeight: now === reach ? 700 : 400, border: now === reach ? "3px solid #111" : "1px solid #999" }}
    >
      {now === reach ? "● " : ""}
      {label}
    </button>
  );
  return (
    <form action={setFarmReach} style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
      <strong>Reached by:</strong>
      {pick("call", "phone call (default)")}
      {pick("form", "its own web form")}
    </form>
  );
}

async function DoorReset({ doorId, title, note, free, children }: { doorId: string; title: string; note: string; free?: number; children?: React.ReactNode }) {
  const { store, wallet } = getServices();
  const door = await store.getDoor(doorId);
  const balance = door ? await wallet.balance(doorId) : null;
  const fee = !door ? 3 : door.status === "unclaimed" ? feeFor(door).credits : creditsFor(door);
  return (
    <section style={{ marginBottom: 40 }}>
      <h2 style={{ fontSize: 20 }}>{title}</h2>
      <p>
        Door <code>{doorId}</code>: {door ? `${door.name}, ${door.status}` : "not built yet"}.
        <br />
        Wallet: <strong data-testid={`credits-${doorId}`}>{balance ? balance.credits : 0} credits</strong>
        {balance && balance.held > 0 ? `, ${balance.held} held` : ""}. One confirmed booking takes {fee}.
      </p>
      {children}
      <form action={resetWallet} style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <input type="hidden" name="doorId" value={doorId} />
        <button name="credits" value="30" style={button}>Set wallet to 30 credits</button>
        {free ? <button name="credits" value={free} style={button}>Set to 5 free bookings ({free} credits)</button> : null}
        <button name="credits" value={fee} style={button}>Leave one booking ({fee} credits)</button>
        <button name="credits" value="0" style={button}>Empty the wallet</button>
      </form>
      <p style={{ fontSize: 14, color: "#555" }}>
        {note} <a href={`/claim/${doorId}`}>Owner page</a> · <a href={`/live?focus=${doorId}`}>Live screen</a>
      </p>
    </section>
  );
}

export default async function ResetDemoBusiness() {
  await connection();
  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "48px 24px", fontFamily: "system-ui, sans-serif", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 24 }}>Reset the demo businesses</h1>
      <p style={{ fontSize: 14, color: "#555" }}>
        Each button also claims the door, sets its limits and cancels its open bookings. CREEM test mode only.
      </p>
      <DoorReset
        doorId={HUSKY_DOOR_ID}
        free={HUSKY_FREE_CREDITS}
        title={`${HUSKY_NAME}: the husky safari booking, the main demo business`}
        note={`Business page and form: ${HUSKY_PATH}. What arrived through the form: ${HUSKY_PATH}/received. On "phone call" the phone that rings is always OWNER_TEST_PHONE. On "its own web form" a browser fills the form on the farm's page. Each reset sets it back to phone call, reads the page again with Keenable and empties the list of arrived requests. The guest pays on arrival, card or cash.`}
      >
        <FarmReach />
      </DoorReset>
      <DoorReset
        doorId={AURORA_DOOR_ID}
        title={`${AURORA_NAME}: northern lights tours, requests go out as a phone call`}
        note="Business page: /kuura-aurora-tours. The phone that rings is always OWNER_TEST_PHONE. Each reset sets it back to call."
      />
      <DoorReset
        doorId={DEMO_DOOR_ID}
        title="Koski Plumbing: the second demo business"
        note="Business page: /demo-business. Requests reach it the way its owner page says, link or call."
      />
      <DoorReset
        doorId={DEMO_FORM_DOOR_ID}
        title="Koski Sauna Repair: requests go through its web form"
        note="A browser on a boat cloud machine fills the form at /demo-business/contact. Watch it on the live screen."
      />
    </main>
  );
}
