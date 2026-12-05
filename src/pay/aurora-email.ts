import { z } from "zod";
import { auroraOutlook } from "@/aurora/tool";
import { creemMode, type Env } from "@/pay/mode";
import { OrderSchema, listKey, orderKey, passKey, readJson, type Kv } from "@/pay/orders";
import { sharedStore } from "@/store/shared";

// The northern lights email of the Findland Pass. Sent only to the address the buyer typed at checkout, only
// when they ticked the box there, at most once a night, and only on a night whose outlook is good. A night counts
// as sent only when Resend has accepted the email.
// OFF unless PASS_AURORA_EMAIL=on, RESEND_API_KEY and EMAIL_FROM (a sender on our own verified domain) are
// all set. While off, the checkout shows no box and the pass page makes no such promise.

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;
const GOOD = new Set(["good", "very good"]);

export type AuroraMail = { key: string; from: string; appUrl: string };

export function auroraMailConfig(env: Env = process.env): AuroraMail | undefined {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (env.PASS_AURORA_EMAIL?.trim().toLowerCase() !== "on" || !key || !from) return undefined;
  return { key, from, appUrl: (env.APP_URL?.trim() || "https://findland.app").replace(/\/+$/, "") };
}
export const auroraEmailOn = (env: Env = process.env) => Boolean(auroraMailConfig(env));

type Night = { label: string; chance: string; chanceLine: string; advice: string; bestHours?: { from: string; to: string } | null };
export type AuroraEmailDeps = {
  env?: Env;
  kv?: Kv;
  fetcher?: typeof fetch;
  now?: () => Date;
  tonight?: () => Promise<{ place: string; night: Night; sources: string[] } | null>;
};

async function tonightFromTool(): Promise<{ place: string; night: Night; sources: string[] } | null> {
  const out = await auroraOutlook({ nights: 1 });
  if ("error" in out) return null;
  const n = out.nights[0] as Night & { kpSource?: { sourceUrl?: string; readAt?: string }; cloud?: { sourceUrl?: string; readAt?: string } };
  const src = (name: string, s?: { sourceUrl?: string; readAt?: string }) => (s?.sourceUrl ? [`${name}: ${s.sourceUrl}${s.readAt ? ` (read ${s.readAt})` : ""}`] : []);
  return { place: out.place, night: n, sources: [...src("Activity, NOAA", n.kpSource), ...src("Cloud, FMI", n.cloud)] };
}

export function mailFor(place: string, night: Night, sources: string[], code: string, appUrl: string) {
  const stop = `${appUrl}/pass/stop?code=${encodeURIComponent(code)}`;
  const lines = [
    `Northern lights in ${place}, ${night.label}: the outlook is ${night.chance}.`,
    "",
    night.chanceLine,
    night.advice,
    night.bestHours ? `Best hours: ${night.bestHours.from} to ${night.bestHours.to}, Finnish time.` : "",
    "",
    `The full outlook, with dark places near town: ${appUrl}/aurora`,
    "This is a forecast, not a promise.",
    "",
    "Where the numbers come from:",
    ...sources,
    "",
    `You get this because you ticked the box when you bought the Findland Pass. At most one email a night. Stop these emails: ${stop}`,
  ].filter((l, i, all) => l !== "" || all[i - 1] !== "");
  return { subject: `Northern lights ${night.label.toLowerCase()} in ${place}: ${night.chance}`, text: lines.join("\n") };
}

// One night is one key: the hours after midnight still belong to the evening before.
const helsinkiNight = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(new Date(now.getTime() - 12 * 3600_000));

/** Run by the evening job. Says what it did in plain numbers. Safe to run again: one email a night per pass. */
export async function sendAuroraEmails(deps: AuroraEmailDeps = {}) {
  const env = deps.env ?? process.env;
  const cfg = auroraMailConfig(env);
  if (!cfg) return { on: false, sent: 0, note: "The northern lights email is off (PASS_AURORA_EMAIL, RESEND_API_KEY and EMAIL_FROM are not all set)." };
  const tonight = await (deps.tonight ?? tonightFromTool)();
  if (!tonight) return { on: true, sent: 0, note: "The outlook could not be read. Nothing sent." };
  if (!GOOD.has(tonight.night.chance)) return { on: true, sent: 0, chance: tonight.night.chance, note: "The outlook is not good tonight. Nothing sent." };

  const kv = deps.kv ?? sharedStore;
  const mode = creemMode(env);
  const now = (deps.now ?? (() => new Date()))();
  const day = helsinkiNight(now);
  const codes = (await readJson(kv, listKey(mode, "pass"), z.array(z.string()))) ?? [];
  let sent = 0;
  let failed = 0;
  for (const code of codes) {
    const order = await readJson(kv, passKey(mode, code), OrderSchema);
    if (!order?.auroraEmail || new Date(order.validUntil).getTime() < now.getTime()) continue;
    const sentKey = `pay:aurora-sent:${mode}:${code}:${day}`;
    if (await kv.getCached(sentKey)) continue;
    // Marked only once Resend accepts it, so a failed send is tried again on the next run. Two runs at once, or a
    // run after a send whose answer was lost, cannot send two: Resend keeps one email per idempotency key.
    const mail = mailFor(tonight.place, tonight.night, tonight.sources, code, cfg.appUrl);
    const started = Date.now();
    let ok = false;
    try {
      const res = await (deps.fetcher ?? fetch)(RESEND_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.key}`, "content-type": "application/json", "idempotency-key": `aurora-${mode}-${code}-${day}` },
        body: JSON.stringify({ from: cfg.from, to: [order.auroraEmail], subject: mail.subject, text: mail.text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      ok = res.ok;
    } catch {
      ok = false;
    }
    console.log(`[resend] aurora email ${Date.now() - started}ms ${ok ? "ok" : "error"}`);
    if (ok) {
      await kv.setCached(sentKey, "1", 3 * 86400);
      sent += 1;
    } else failed += 1;
  }
  return { on: true, sent, failed, chance: tonight.night.chance, note: `Outlook ${tonight.night.chance}. ${sent} sent.` };
}

/** The stop link in every email. */
export async function stopAuroraEmail(code: string, deps: { env?: Env; kv?: Kv } = {}): Promise<boolean> {
  const kv = deps.kv ?? sharedStore;
  const mode = creemMode(deps.env ?? process.env);
  const order = await readJson(kv, passKey(mode, code), OrderSchema);
  if (!order) return false;
  const without = JSON.stringify({ ...order, auroraEmail: undefined });
  await kv.setCached(passKey(mode, code), without, 200 * 86400);
  await kv.setCached(orderKey(mode, order.checkoutId), without, 200 * 86400);
  return true;
}
