import { z } from "zod";
import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";

const TIMEOUT_MS = 10_000;
const RESEND_URL = "https://api.resend.com/emails";
const SentSchema = z.object({ id: z.string() });

export type EmailConfig = { key: string; to: string; from: string; appUrl: string };

// RESEND_API_KEY and OWNER_TEST_EMAIL both set: email is on. Every email goes only to OWNER_TEST_EMAIL (the
// team's inbox), whatever address the business has.
export function emailConfig(env: Record<string, string | undefined> = process.env): EmailConfig | undefined {
  const key = env.RESEND_API_KEY?.trim();
  const to = env.OWNER_TEST_EMAIL?.trim();
  if (!key || !to) return undefined;
  return {
    key,
    to,
    from: env.EMAIL_FROM?.trim() || "FindLand <onboarding@resend.dev>",
    appUrl: (env.APP_URL?.trim() || "https://findland.app").replace(/\/+$/, ""),
  };
}

// "Fri 4 Dec at 21:00" in Helsinki time. A time without an offset is already local.
export function whenLabel(when: string): string {
  const local = !/(Z|[+-]\d{2}:?\d{2})$/.test(when);
  const d = new Date(local ? `${when}Z` : when);
  if (Number.isNaN(d.getTime())) return when;
  const zone = local ? "UTC" : "Europe/Helsinki";
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zone });
  return `${day.replace(",", "")} at ${time}`;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function emailFor(door: Door, booking: Booking, appUrl: string) {
  const r = booking.request;
  const when = whenLabel(r.when);
  const url = `${appUrl}/r/${encodeURIComponent(booking.id)}`;
  const ask = `${r.guestName} would like ${r.what} for ${r.partySize} on ${when}.`;
  const subject = `Booking request for ${door.name}: ${r.what}, ${when}, ${r.partySize} ${r.partySize === 1 ? "person" : "people"}`;
  const text = [
    `Hello ${door.name},`,
    "",
    ask,
    "Can you take it? Answer with one tap: yes, no, or another time.",
    url,
    "",
    "FindLand sends this for the guest's AI assistant. The guest pays you as usual.",
    "Demo: this email goes to the FindLand team's inbox, not to the business.",
  ].join("\n");
  const html = `<div style="font:16px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0B0F17;max-width:520px">
<p>Hello ${escape(door.name)},</p>
<p><b>${escape(ask)}</b></p>
<p>Can you take it? Answer with one tap: yes, no, or another time.</p>
<p><a href="${escape(url)}" style="display:inline-block;background:#2D5BD7;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">Answer the request</a></p>
<p style="color:#6B7588;font-size:13px">FindLand sends this for the guest's AI assistant. The guest pays you as usual.<br>Demo: this email goes to the FindLand team's inbox, not to the business.</p>
</div>`;
  return { subject, text, html, url };
}

// Emails the owner the request with one link to the confirm page. The confirm page is the answer either way.
export class EmailOwnerChannel implements OwnerChannel {
  constructor(
    private config: EmailConfig,
    private fetcher: typeof fetch = fetch,
  ) {}

  async send(door: Door, booking: Booking): Promise<{ ref: string }> {
    const started = performance.now();
    const ms = () => Math.round(performance.now() - started);
    const mail = emailFor(door, booking, this.config.appUrl);
    try {
      const res = await this.fetcher(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.key}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `booking-${booking.id}`,
        },
        body: JSON.stringify({ from: this.config.from, to: [this.config.to], subject: mail.subject, text: mail.text, html: mail.html }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      const { id } = SentSchema.parse(await res.json());
      console.log(`[email] send ${booking.id} ${ms()}ms ok`);
      return { ref: `email ${id}` };
    } catch (err) {
      console.log(`[email] send ${booking.id} ${ms()}ms error ${(err as Error).message}`);
      throw err;
    }
  }
}

// Whatever way a request goes (call, form or link), the owner also gets it by email with the confirm link, when
// email is on. An email that fails is logged and never fails the booking: the confirm page is there either way.
export function withEmail(link: OwnerChannel, config = emailConfig(), fetcher: typeof fetch = fetch): OwnerChannel {
  if (!config) return link;
  const email = new EmailOwnerChannel(config, fetcher);
  return {
    async send(door, booking) {
      const sent = await link.send(door, booking);
      try {
        const mailed = await email.send(door, booking);
        return { ...sent, ref: `${sent.ref} + ${mailed.ref}` };
      } catch {
        return sent;
      }
    },
  };
}
