import type { Metadata } from "next";
import { connection } from "next/server";
import { DEMO_DOOR_ID } from "@/keenable/monitor/demo-price";
import { creditsFor, feeFor } from "@/pricing/fee";
import { getServices } from "@/services";
import { resetWallet } from "./actions";

export const metadata: Metadata = { title: "Reset the demo business", robots: { index: false } };

export const instant = false;

const button = { padding: "14px 20px", fontSize: 18, cursor: "pointer" } as const;

export default async function ResetDemoBusiness() {
  await connection();
  const { store, wallet } = getServices();
  const door = await store.getDoor(DEMO_DOOR_ID);
  const balance = door ? await wallet.balance(DEMO_DOOR_ID) : null;
  const fee = !door ? 3 : door.status === "unclaimed" ? feeFor(door).credits : creditsFor(door);
  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "48px 24px", fontFamily: "system-ui, sans-serif", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 24 }}>Reset the demo business</h1>
      <p>
        Door <code>{DEMO_DOOR_ID}</code>: {door ? `${door.name}, ${door.status}` : "not built yet"}.
        <br />
        Wallet: <strong data-testid="credits">{balance ? balance.credits : 0} credits</strong>
        {balance && balance.held > 0 ? `, ${balance.held} held` : ""}. One confirmed booking takes {fee}.
      </p>
      <form action={resetWallet} style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button name="credits" value="30" style={button}>Set wallet to 30 credits</button>
        <button name="credits" value={fee} style={button}>Leave one booking ({fee} credits)</button>
        <button name="credits" value="0" style={button}>Empty the wallet</button>
      </form>
      <p style={{ fontSize: 14, color: "#555" }}>
        Each button also claims the door, sets its limits if it has none and cancels its open bookings. CREEM test
        mode only. <a href={`/claim/${DEMO_DOOR_ID}`}>Owner page</a> · <a href="/demo-business">Business page</a>
      </p>
    </main>
  );
}
