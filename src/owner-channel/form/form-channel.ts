import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import { FillResultSchema, type FillResult } from "@/owner-channel/form/fill-result";

const TIMEOUT_MS = 15_000;
const CHECK_TIMEOUT_MS = 3_000;

// For a door whose way in is a web form (bookingMethod "form"): asks the browser service
// (browser/server.ts) to fill and submit the form once. Every other door, and every fill that stops
// before it submits (captcha, host not allowed, service down), goes to the fallback channel, so the
// owner still gets the confirm page. A request that went out through the form is never sent twice.
export class FormOwnerChannel implements OwnerChannel {
  private baseUrl: string;

  constructor(
    private fallback: OwnerChannel,
    baseUrl = process.env.BROWSER_AGENT_URL ?? "",
    private token = process.env.BROWSER_AGENT_TOKEN ?? "",
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  async send(door: Door, booking: Booking): Promise<{ ref: string }> {
    if (door.bookingMethod !== "form" || !this.baseUrl) return this.fallback.send(door, booking);
    const started = performance.now();
    const ms = () => Math.round(performance.now() - started);
    const ref = { ref: `form ${this.baseUrl}/files/${booking.id}/after.png` };
    let problem: string;
    try {
      const res = await fetch(`${this.baseUrl}/fill`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
        body: JSON.stringify({ bookingId: booking.id, door, booking, wait: true }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      const result = FillResultSchema.parse(await res.json());
      if (result.status === "done") {
        console.log(`[form] fill ${booking.id} ${ms()}ms ok`);
        return ref;
      }
      problem = `${result.status}: ${result.reason ?? "no reason"}`;
      if (result.submitted) return this.alreadyOut(booking, ms(), problem, ref);
    } catch (err) {
      problem = (err as Error).message;
      // The call failed or timed out, but the fill may be waiting its turn or already out.
      const job = await this.job(booking.id);
      if (job && (job.status === "running" || job.submitted)) return this.alreadyOut(booking, ms(), problem, ref);
    }
    console.log(`[form] fill ${booking.id} ${ms()}ms error ${problem}; using the confirm page`);
    return this.fallback.send(door, booking);
  }

  private alreadyOut(booking: Booking, ms: number, problem: string, ref: { ref: string }) {
    console.log(`[form] fill ${booking.id} ${ms}ms error ${problem}; the form is submitted or in progress, no second send`);
    return ref;
  }

  private async job(id: string): Promise<FillResult | null> {
    try {
      const res = await fetch(`${this.baseUrl}/jobs/${id}`, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
      return res.ok ? FillResultSchema.parse(await res.json()) : null;
    } catch {
      return null;
    }
  }
}
