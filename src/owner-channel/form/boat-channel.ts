import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import { formFor } from "@/owner-channel/form/allowed-forms";

const TIMEOUT_MS = 8_000;

export function appUrl(): string {
  const set = process.env.APP_URL?.trim();
  if (set) return set.replace(/\/+$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return prod ? `https://${prod}` : `http://localhost:${process.env.PORT ?? 3000}`;
}

// Sends a request through a business's own web form: a browser on a boat cloud machine types it in.
// Today that is allowed only for the forms of our own demo businesses (allowed-forms.ts). Any other door throws, and the
// router then uses the confirm page. The fill takes about 15 seconds, so this only starts it:
// /api/form/fill answers at once and does the work after the response.
export class BoatFormChannel implements OwnerChannel {
  async send(door: Door, booking: Booking): Promise<{ ref: string }> {
    // booking.demoMode: a request for a real business that demo mode redirected to our own form.
    const formUrl = formFor(booking);
    if (!formUrl || door.website !== formUrl) {
      throw new Error("the browser may only fill the Findland demo form");
    }
    // No pretend fill in the app: without the key the request goes to the confirm page, and the log says why.
    if (!process.env.BOAT_API_KEY) throw new Error("BOAT_API_KEY is not set");
    const started = performance.now();
    let outcome = "error";
    try {
      const res = await fetch(`${appUrl()}/api/form/fill`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`form fill did not start: HTTP ${res.status}`);
      outcome = "ok";
      return { ref: `form ${formUrl}` };
    } finally {
      console.log(`[form] start boat fill ${booking.id} ${Math.round(performance.now() - started)}ms ${outcome}`);
    }
  }
}
