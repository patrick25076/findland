import type { Metadata } from "next";
import { connection } from "next/server";
import { AURORA_DOOR_ID, AURORA_NAME } from "@/demo-aurora/door";
import { HUSKY_DOOR_ID, HUSKY_FREE_CREDITS, HUSKY_NAME, HUSKY_PATH, huskyReachOf } from "@/demo-husky/farm";
import { DEMO_DOOR_ID } from "@/keenable/monitor/demo-price";
import { DEMO_FORM_DOOR_ID } from "@/owner-channel/form/demo-form-door";
import { creditsFor, feeFor } from "@/pricing/fee";
import { getServices } from "@/services";
import { STAGE_CALLS_MINUTES, stageCallsUntil } from "@/safe/stage-calls";
import { requireStagePage } from "@/safety/stage-gate";
import { resetWallet, setFarmReach, switchStageCalls } from "./actions";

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

// The one switch that lets a booking request ring the test phone. Off by default, off by itself after 30 minutes.
async function StageCalls() {
  const until = await stageCallsUntil();
  const on = until !== null;
  const at = until
    ? new Date(until).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki" })
    : "";
  const pick = (value: "on" | "off", label: string, active: boolean) => (
    <button
      name="stage"
      value={value}
      data-testid={`stage-${value}`}
      aria-pressed={active}
      style={{ ...button, fontWeight: active ? 700 : 400, border: active ? "3px solid #111" : "1px solid #999" }}
    >
      {active ? "● " : ""}
      {label}
    </button>
  );
  return (
    <section style={{ marginBottom: 40, padding: 16, border: on ? "3px solid #b00020" : "1px solid #999", borderRadius: 8 }}>
      <h2 style={{ fontSize: 20, marginTop: 0 }}>Stage calls</h2>
      <p data-testid="stage-state">
        {on ? (
          <strong>ON until {at} (Finnish time). A request to a demo business rings the test phone.</strong>
        ) : (
          <strong>OFF. No request can ring any phone.</strong>
        )}
      </p>
      <form action={switchStageCalls} style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {pick("on", `ON for ${STAGE_CALLS_MINUTES} minutes`, on)}
        {pick("off", "OFF", !on)}
      </form>
      <p style={{ fontSize: 14, color: "#555" }}>
        Switch it on just before the stage demo. It turns itself off after {STAGE_CALLS_MINUTES} minutes. Only the
        demo businesses on this page can be called, and the phone that rings is always OWNER_TEST_PHONE. A real
        business is never called, written to or sent a form: an assistant gets a booking plan with the business&apos;s own
        booking link instead. While this is off, a request to a demo business gets the answer &quot;this demo business
        answers by phone during live demos only&quot;.
      </p>
    </section>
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
  await requireStagePage("/demo-business/reset");
  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "48px 24px", fontFamily: "system-ui, sans-serif", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 24 }}>Reset the demo businesses</h1>
      <p style={{ fontSize: 14, color: "#555" }}>
        Each button also claims the door, sets its limits and cancels its open bookings. CREEM test mode only.
      </p>
      <StageCalls />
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
