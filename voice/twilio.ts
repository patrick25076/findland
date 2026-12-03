import { createHmac, timingSafeEqual } from "node:crypto";

// Twilio over plain REST and TwiML. Calls go only to OWNER_TEST_PHONE (a teammate), never to a door's number.
const TIMEOUT_MS = 10_000;

export type TwilioEnv = { sid: string; token: string; from: string; to: string };

export function twilioEnv(): TwilioEnv | null {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const to = process.env.OWNER_TEST_PHONE;
  return sid && token && from && to ? { sid, token, from, to } : null;
}

export async function placeCall(env: TwilioEnv, twimlUrl: string, statusUrl: string): Promise<string> {
  if (env.to.replace(/\s/g, "").startsWith("+358")) {
    throw new Error("refusing a +358 number: Twilio blocks automated calls to Finland");
  }
  const started = performance.now();
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.sid}/Calls.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${env.sid}:${env.token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: env.to, From: env.from, Url: twimlUrl, StatusCallback: statusUrl }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json()) as { sid?: string; message?: string };
    if (!res.ok || !body.sid) throw new Error(`HTTP ${res.status} ${body.message ?? ""}`);
    console.log(`[twilio] create call ${Math.round(performance.now() - started)}ms ok ${body.sid}`);
    return body.sid;
  } catch (err) {
    console.log(`[twilio] create call ${Math.round(performance.now() - started)}ms error ${(err as Error).message}`);
    throw err;
  }
}

// https://www.twilio.com/docs/usage/security#validating-requests
export function validSignature(token: string, url: string, params: URLSearchParams, signature: string): boolean {
  const data = [...params.keys()].sort().reduce((acc, k) => acc + k + (params.get(k) ?? ""), url);
  const expected = createHmac("sha1", token).update(data).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const VOICE = 'voice="Polly.Joanna" language="en-US"';

export function twimlAsk(lines: string[], heardUrl: string): string {
  const intro = lines.slice(0, -1).map((l) => `<Say ${VOICE}>${esc(l)}</Say>`).join("");
  const question = lines[lines.length - 1];
  return (
    `<?xml version="1.0" encoding="UTF-8"?><Response>${intro}` +
    `<Gather input="speech" language="en-US" speechTimeout="auto" action="${esc(heardUrl)}" method="POST">` +
    `<Say ${VOICE}>${esc(question)}</Say></Gather>` +
    `<Redirect method="POST">${esc(heardUrl)}</Redirect></Response>`
  );
}

export function twimlSayAndHangUp(line: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say ${VOICE}>${esc(line)}</Say><Hangup/></Response>`;
}
