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

// "Fri 4 Dec" and "21:00" in Helsinki time. A time without an offset is already local.
export function whenParts(when: string): { day: string; clock: string } {
  const local = !/(Z|[+-]\d{2}:?\d{2})$/.test(when);
  const d = new Date(local ? `${when}Z` : when);
  if (Number.isNaN(d.getTime())) return { day: when, clock: "" };
  const zone = local ? "UTC" : "Europe/Helsinki";
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: zone });
  const clock = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zone });
  return { day: day.replace(",", ""), clock };
}

export function whenLabel(when: string): string {
  const { day, clock } = whenParts(when);
  return clock ? `${day} at ${clock}` : day;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

export function emailFor(door: Door, booking: Booking, appUrl: string) {
  const r = booking.request;
  const when = whenLabel(r.when);
  const { day, clock } = whenParts(r.when);
  const url = `${appUrl}/r/${encodeURIComponent(booking.id)}`;
  const people = `${r.partySize} ${r.partySize === 1 ? "person" : "people"}`;
  const ask = `${r.guestName} would like ${r.what} for ${people}.`;
  const subject = `Booking request for ${door.name}: ${r.what}, ${when}, ${people}`;
  const text = [
    `${door.name}`,
    `${when}`,
    "",
    ask,
    "Can you take it? Yes, no, or another time, with one tap:",
    url,
    "",
    "FindLand asks for the guest's AI assistant. The guest pays you as usual.",
  ].join("\n");
  const place = [door.name, door.town].filter(Boolean).join(" · ");
  const html = `<!doctype html><html><head><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"></head>
<body style="margin:0;padding:0;background:#06080D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#06080D;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#0E131D;border-radius:22px;overflow:hidden;border:1px solid #1B2230">
<tr><td style="padding:0"><img src="${appUrl}/brand/email-sky.png" width="560" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:18px 28px 0">
<span style="font:300 60px/1 ${SERIF};color:#EEF2F6;letter-spacing:-1px">${escape(clock)}</span>
<div style="font:700 17px/1.4 ${SANS};color:#EEF2F6;margin-top:10px">${escape(day)}</div>
<div style="font:400 15px/1.4 ${SANS};color:#8A94A6">${escape(place)}</div>
</td></tr>
<tr><td style="padding:18px 28px 0;font:400 19px/1.5 ${SERIF};color:#DCE3EB">${escape(ask)}</td></tr>
<tr><td style="padding:6px 28px 0;font:400 15px/1.5 ${SANS};color:#8A94A6">Can you take it? Yes, no, or another time, with one tap.</td></tr>
<tr><td style="padding:22px 28px 8px"><a href="${escape(url)}" style="display:inline-block;background:#2D5BD7;color:#FFFFFF;text-decoration:none;padding:15px 28px;border-radius:999px;font:600 16px/1 ${SANS}">Answer the request</a></td></tr>
<tr><td style="padding:26px 28px 24px">
<img src="${appUrl}/brand/wordmark-frost.png" width="104" alt="FindLand" style="display:block;border:0;height:auto">
<div style="font:400 12.5px/1.5 ${SANS};color:#6B7588;margin-top:10px">FindLand asks for the guest's AI assistant. The guest pays you as usual.</div>
</td></tr>
</table></td></tr></table></body></html>`;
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
