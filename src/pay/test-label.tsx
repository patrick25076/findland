import { creemMode } from "@/pay/mode";

const STYLE = {
  display: "inline-block",
  padding: "2px 10px",
  borderRadius: 999,
  border: "1px solid #b7791f",
  background: "#fff7e0",
  color: "#7a4d00",
  font: "600 12px/1.6 system-ui, sans-serif",
  letterSpacing: "0.02em",
} as const;

/**
 * Shown on every page that takes money while real payments are off. Nothing is rendered in live mode.
 * `always` is for the demo farm's credit wallet, which stays on CREEM test mode whatever the switch says.
 */
export function TestModeLabel({ always = false }: { always?: boolean }) {
  if (!always && creemMode() === "live") return null;
  return (
    <span style={STYLE} data-test-mode="1" title="Payments on this page use CREEM test mode. No real card is charged.">
      Test mode: no real money is taken
    </span>
  );
}
