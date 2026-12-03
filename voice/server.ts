// The voice agent: phones the owner of a claimed door and asks one question, then writes the answer
// and the transcript onto the booking. Run: see voice/README.md
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { z } from "zod";
import { BookingSchema, type Booking } from "@/contracts/booking";
import { DoorSchema, type Door } from "@/contracts/door";
import type { OwnerAnswer } from "@/contracts/owner-answer";
import { createBookingFlow, FlowError } from "@/flow/booking-flow";
import { closingLine, openingLines, retryLine } from "@/owner-channel/voice/call-script";
import { getServices, isReal } from "@/services";
import { storeStatus } from "@/store/shared";
import { ClaudeAnswerReader } from "@/reader/claude-answer-reader";
import { callPage, phonePage } from "./pages";
import { placeCall, twilioEnv, twimlAsk, twimlSayAndHangUp } from "./twilio";

const PORT = Number(process.env.VOICE_PORT ?? 8787);
const MAX_TRIES = 2;

type Line = { who: "agent" | "owner"; text: string };
export type Call = {
  id: string;
  door: Door;
  booking: Booking;
  status: "ringing" | "talking" | "done";
  via: "browser" | "phone";
  lines: Line[];
  tries: number;
  answer?: OwnerAnswer;
  twilioSid?: string;
  // Secret part of the Twilio webhook addresses of this call.
  key: string;
  // True once the owner has spoken: a hang-up after that is not "could not reach".
  reading?: boolean;
};

const calls = new Map<string, Call>();
const services = getServices();
const reader = new ClaudeAnswerReader();
const flow = createBookingFlow({ ...services, reader });

const StartSchema = z.object({ door: DoorSchema, booking: BookingSchema });
const ReplySchema = z.object({ said: z.string().max(2000) });

function transcript(call: Call): string {
  return call.lines.map((l) => `${l.who === "agent" ? "Agent" : "Owner"}: ${l.text}`).join("\n");
}

// One owner reply: read it with the model, then either ask again or finish the call on the booking.
async function hear(call: Call, said: string): Promise<{ done: boolean; say: string; answer?: OwnerAnswer }> {
  if (call.status === "done") return { done: true, say: call.answer ? closingLine(call.answer) : "Goodbye.", answer: call.answer };
  call.status = "talking";
  call.tries += 1;
  const text = said.trim();
  if (text) call.lines.push({ who: "owner", text });

  if (!text) {
    if (call.tries < MAX_TRIES) {
      const again = retryLine(call.booking);
      call.lines.push({ who: "agent", text: again });
      return { done: false, say: again };
    }
    const bye = "Sorry, I could not hear an answer. Goodbye.";
    call.lines.push({ who: "agent", text: bye });
    await couldNotReach(call, "the call was answered but nobody spoke");
    return { done: true, say: bye };
  }
  call.reading = true;
  const answer = await reader.read(text, call.booking.request);
  return finish(call, answer);
}

async function finish(call: Call, answer: OwnerAnswer) {
  const say = closingLine(answer);
  call.lines.push({ who: "agent", text: say });
  call.answer = answer;
  call.status = "done";
  const b = await services.store.getBooking(call.id);
  if (b) await services.store.saveBooking({ ...b, transcript: transcript(call) });
  try {
    const after = await flow.answer(call.id, answer);
    console.log(`[voice] call ${call.id} answered ${answer.kind}, booking ${after.status}`);
  } catch (e) {
    if (!(e instanceof FlowError)) throw e;
    console.log(`[voice] call ${call.id} answered ${answer.kind}, flow said: ${e.message}`);
  }
  return { done: true, say, answer };
}

const OPEN = ["requested", "sent_to_owner"];

// Nobody answered (or the line dropped before an answer): the booking ends refused with the reason
// "could not reach", and anything held for it is released. The owner is not charged.
async function couldNotReach(call: Call, why: string) {
  if (call.status === "done" || call.reading) return;
  call.status = "done";
  const b = await services.store.getBooking(call.id);
  if (!b || !OPEN.includes(b.status)) return;
  const reason = `could not reach the business by phone: ${why}`;
  await services.store.saveBooking({
    ...b,
    status: "refused",
    refusedReason: reason,
    transcript: transcript(call) || undefined,
    updatedAt: new Date().toISOString(),
  });
  await services.store.log({ kind: "refusal", doorId: b.doorId, bookingId: b.id, text: `refused: ${reason}` });
  await services.wallet.release(b.doorId, b.id);
  console.log(`[voice] call ${call.id} could not reach: ${why}`);
}

function sameKey(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function publicUrl(req: IncomingMessage): string {
  if (process.env.VOICE_PUBLIC_URL) return process.env.VOICE_PUBLIC_URL.replace(/\/+$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string) ?? "http";
  return `${proto}://${req.headers.host}`;
}

async function body(req: IncomingMessage): Promise<string> {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 200_000) throw new Error("body too large");
  }
  return data;
}

function send(res: ServerResponse, status: number, type: string, payload: string) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(payload);
}
const json = (res: ServerResponse, status: number, data: unknown) =>
  send(res, status, "application/json", JSON.stringify(data));
const xml = (res: ServerResponse, payload: string) => send(res, 200, "text/xml", payload);

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://local");
  const parts = url.pathname.split("/").filter(Boolean);
  const call = parts[1] ? calls.get(parts[1]) : undefined;

  if (req.method === "GET" && url.pathname === "/") return send(res, 200, "text/html", phonePage());
  if (req.method === "GET" && url.pathname === "/health") {
    return json(res, 200, {
      ok: true,
      store: storeStatus().kind,
      wallet: isReal("wallet") ? "real" : "fake",
      reader: process.env.ANTHROPIC_API_KEY ? "claude" : "fake",
      phone: Boolean(twilioEnv()),
      twilioHost: twilioEnv()?.host,
      calls: calls.size,
    });
  }

  if (req.method === "POST" && url.pathname === "/calls") {
    const parsed = StartSchema.safeParse(JSON.parse(await body(req)));
    if (!parsed.success) return json(res, 400, { error: parsed.error.message });
    let { door, booking } = parsed.data;
    const base = publicUrl(req);
    let c = calls.get(booking.id);
    if (!c) {
      const env = twilioEnv();
      if (env) {
        // This address is public and a call rings a real phone: only a booking that is really waiting in
        // the store, on a demo door, one call at a time. Anything else gets an error (the app then falls
        // back to the confirm page).
        const stored = await services.store.getBooking(booking.id);
        const storedDoor = stored ? await services.store.getDoor(stored.doorId) : null;
        if (!stored || !storedDoor || !OPEN.includes(stored.status)) {
          return json(res, 409, { error: "no open booking with this id" });
        }
        if (!storedDoor.id.startsWith("door-demo")) {
          return json(res, 409, { error: "phone calls are made only for demo businesses today" });
        }
        if ([...calls.values()].some((x) => x.via === "phone" && x.status !== "done")) {
          return json(res, 409, { error: "another phone call is in progress" });
        }
        door = storedDoor;
        booking = stored;
      }
      c = { id: booking.id, door, booking, status: "ringing", via: "browser", lines: [], tries: 0, key: randomBytes(16).toString("hex") };
      calls.set(c.id, c);
      if (env) {
        c.via = "phone";
        try {
          const hook = (step: string) => `${base}/twilio/${c!.id}/${step}?k=${c!.key}`;
          c.twilioSid = await placeCall(env, hook("start"), hook("status"));
        } catch (e) {
          calls.delete(c.id);
          return json(res, 502, { error: `phone call failed: ${(e as Error).message}` });
        }
      }
      console.log(`[voice] call ${c.id} ringing via ${c.via} for ${door.name}`);
    }
    return json(res, 200, { ref: c.twilioSid ?? c.id, url: `${base}/call/${c.id}` });
  }

  if (req.method === "GET" && url.pathname === "/calls") {
    const ringing = [...calls.values()].filter((c) => c.status !== "done");
    return json(res, 200, ringing.map((c) => ({ id: c.id, door: c.door.name, what: c.booking.request.what })));
  }

  if (parts[0] === "call" && !call) return json(res, 404, { error: "no such call" });
  if (req.method === "GET" && parts[0] === "call" && parts.length === 2) {
    return send(res, 200, "text/html", callPage(call!, openingLines(call!.door, call!.booking)));
  }
  if (req.method === "POST" && parts[0] === "call" && parts[2] === "open") {
    if (call!.status === "ringing") {
      call!.status = "talking";
      for (const text of openingLines(call!.door, call!.booking)) call!.lines.push({ who: "agent", text });
    }
    return json(res, 200, { ok: true });
  }
  if (req.method === "POST" && parts[0] === "call" && parts[2] === "reply") {
    const parsed = ReplySchema.safeParse(JSON.parse(await body(req)));
    if (!parsed.success) return json(res, 400, { error: parsed.error.message });
    return json(res, 200, await hear(call!, parsed.data.said));
  }

  if (parts[0] === "twilio") {
    const tc = calls.get(parts[1] ?? "");
    if (!tc || !sameKey(url.searchParams.get("k") ?? "", tc.key)) return json(res, 403, { error: "not allowed" });
    const params = new URLSearchParams(await body(req));
    const heardUrl = `${publicUrl(req)}/twilio/${tc.id}/heard?k=${tc.key}`;
    if (parts[2] === "start") {
      const lines = openingLines(tc.door, tc.booking);
      tc.status = "talking";
      for (const text of lines) tc.lines.push({ who: "agent", text });
      return xml(res, twimlAsk(lines, heardUrl));
    }
    if (parts[2] === "heard") {
      // Twilio also posts here when the owner hangs up while we listen.
      if (params.get("CallStatus") === "completed") {
        await couldNotReach(tc, "the call ended before an answer");
        return xml(res, twimlSayAndHangUp("Goodbye."));
      }
      const out = await hear(tc, params.get("SpeechResult") ?? "");
      return xml(res, out.done ? twimlSayAndHangUp(out.say) : twimlAsk([out.say], heardUrl));
    }
    if (parts[2] === "status") {
      const status = params.get("CallStatus") ?? "";
      console.log(`[twilio] call ${tc.id} status ${status} ${params.get("CallDuration") ?? 0}s`);
      if (["no-answer", "busy", "failed", "canceled"].includes(status)) {
        await couldNotReach(tc, status === "no-answer" ? "nobody answered the call" : `the call ended as ${status}`);
      } else if (status === "completed") {
        await couldNotReach(tc, "the call ended before an answer");
      }
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { error: "not found" });
}

createServer((req, res) => {
  route(req, res).catch((err) => {
    console.log(`[voice] ${req.method} ${req.url} error ${(err as Error).message}`);
    if (!res.headersSent) json(res, 500, { error: "voice service error" });
  });
}).listen(PORT, () => {
  console.log(`voice agent on http://localhost:${PORT} store=${storeStatus().kind} phone=${Boolean(twilioEnv())}`);
});
