// Twilio over plain REST and TwiML. The only thing this file ever asks Twilio to do is create an outbound
// call to OWNER_TEST_PHONE (the project owner's own phone), never to a door's number.
const TIMEOUT_MS = 10_000;
const RING_SECONDS = 25;
const MAX_CALL_SECONDS = 120;

export type TwilioEnv = { account: string; user: string; pass: string; host: string; from: string; to: string };

// With an API key the address is the key's own region (TWILIO_EDGE + TWILIO_REGION, for example dublin.ie1).
export function twilioEnv(): TwilioEnv | null {
  const e = process.env;
  const account = e.TWILIO_ACCOUNT_SID;
  const from = e.TWILIO_FROM_NUMBER;
  const to = e.OWNER_TEST_PHONE;
  if (!account || !from || !to) return null;
  if (e.TWILIO_API_KEY_SID && e.TWILIO_API_KEY_SECRET) {
    const host = e.TWILIO_EDGE && e.TWILIO_REGION ? `api.${e.TWILIO_EDGE}.${e.TWILIO_REGION}.twilio.com` : "api.twilio.com";
    return { account, user: e.TWILIO_API_KEY_SID, pass: e.TWILIO_API_KEY_SECRET, host, from, to };
  }
  if (!e.TWILIO_AUTH_TOKEN) return null;
  return { account, user: account, pass: e.TWILIO_AUTH_TOKEN, host: "api.twilio.com", from, to };
}

export async function placeCall(env: TwilioEnv, twimlUrl: string, statusUrl: string): Promise<string> {
  if (env.to.replace(/\s/g, "").startsWith("+358")) {
    throw new Error("refusing a +358 number: Twilio blocks automated calls to Finland");
  }
  const started = performance.now();
  try {
    const res = await fetch(`https://${env.host}/2010-04-01/Accounts/${env.account}/Calls.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${env.user}:${env.pass}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: env.to,
        From: env.from,
        Url: twimlUrl,
        StatusCallback: statusUrl,
        Timeout: String(RING_SECONDS),
        TimeLimit: String(MAX_CALL_SECONDS),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json()) as { sid?: string; code?: number; message?: string };
    if (!res.ok || !body.sid) throw new Error(`HTTP ${res.status} code ${body.code ?? "?"} ${body.message ?? ""}`);
    console.log(`[twilio] create call ${Math.round(performance.now() - started)}ms ok ${body.sid}`);
    return body.sid;
  } catch (err) {
    const safe = (err as Error).message.replaceAll(env.to, "(owner phone)").replaceAll(env.account, "(account)");
    console.log(`[twilio] create call ${Math.round(performance.now() - started)}ms error ${safe}`);
    throw new Error(safe);
  }
}

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const VOICE = 'voice="Polly.Joanna-Neural" language="en-US"';

export function twimlAsk(lines: string[], heardUrl: string): string {
  const intro = lines.slice(0, -1).map((l) => `<Say ${VOICE}>${esc(l)}</Say>`).join("");
  const question = lines[lines.length - 1];
  return (
    `<?xml version="1.0" encoding="UTF-8"?><Response>${intro}` +
    `<Gather input="speech" language="en-US" speechTimeout="auto" timeout="6" hints="yes, no, another time, o'clock, tomorrow, instead" action="${esc(heardUrl)}" method="POST">` +
    `<Say ${VOICE}>${esc(question)}</Say></Gather>` +
    `<Redirect method="POST">${esc(heardUrl)}</Redirect></Response>`
  );
}

export function twimlSayAndHangUp(line: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say ${VOICE}>${esc(line)}</Say><Hangup/></Response>`;
}
