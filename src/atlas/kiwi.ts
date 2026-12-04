import { createHash } from "node:crypto";
import { z } from "zod";
import { defaultCounter, type Counter } from "@/safe/limits";
import { sharedStore } from "@/store/shared";
import { UA, fake, fixture } from "@/atlas/net";

// Flight search through Kiwi.com's public MCP server (https://mcp.kiwi.com, no key).
// Adapted from lib/kiwi.ts of the owner's Atlas project. The protections are Atlas's, made stricter and
// shared between all instances through the store:
// - the same search is answered from a memo for 3 hours and is never sent twice at once,
// - a hard cap of 300 searches a day for the whole site, counted before a search leaves,
// - any refusal from Kiwi (403, 429 or another 4xx) stops every search for an hour, a failure for 5 minutes,
// - no retries against a refusal, one fresh session when Kiwi says the session is gone.

const ENDPOINT = "https://mcp.kiwi.com/";
const HEADERS = { "User-Agent": UA, "Content-Type": "application/json", Accept: "application/json, text/event-stream" };

export const DAILY_CAP = 300;
const MEMO_SECONDS = 3 * 3600;
const REFUSED_SECONDS = 3600;
const FAILED_SECONDS = 300;
const TIMEOUT_MS = 12_000;
const STOP_KEY = "atlas:kiwi:stopped";

const Segment = z.object({ carrierName: z.string().optional(), flightNumber: z.string().optional() });
const Leg = z.object({
  departureTime: z.string(),
  arrivalTime: z.string(),
  durationSeconds: z.number(),
  stops: z.number(),
  route: z.array(z.string()),
  segments: z.array(Segment).default([]),
});
const Itinerary = z.object({
  id: z.string(),
  price: z.number(),
  totalDurationSeconds: z.number(),
  bookingUrl: z.string().url(),
  baggage: z.object({ personalItem: z.number(), cabinBag: z.number(), checkedBag: z.number() }).partial().nullish(),
  outbound: Leg,
  inbound: Leg.nullish(),
});
const Result = z.object({ currency: z.string().default("EUR"), itineraries: z.array(Itinerary).default([]) });

export type KiwiItinerary = z.infer<typeof Itinerary>;
export type KiwiAnswer = { itineraries: KiwiItinerary[]; readAt: string };

export type SearchArgs = { from: string; to: string; date: string; dateTo?: string; returnDate?: string; adults: number };

export class KiwiStop extends Error {
  constructor(
    public why: "cap" | "refused" | "failed",
    message: string,
  ) {
    super(message);
  }
}

const STOP_TEXT = {
  cap: `The flight search has used its ${DAILY_CAP} searches for today, so no new price was fetched.`,
  refused: "Kiwi.com refused a search a short while ago, so the flight search is paused for up to an hour.",
  failed: "Kiwi.com did not answer, so no flight price was fetched. Try again in a few minutes.",
};

const kiwiDate = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const keyOf = (a: SearchArgs) =>
  createHash("sha256")
    .update(JSON.stringify([a.from.trim().toLowerCase().replace(/\s+/g, " "), a.to.toUpperCase(), a.date, a.dateTo ?? "", a.returnDate ?? "", a.adults]))
    .digest("hex")
    .slice(0, 24);

let session: string | null = null;
let rpcId = 0;

async function post(body: unknown): Promise<{ status: number; sid: string | null; events: Record<string, unknown>[] }> {
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: session ? { ...HEADERS, "mcp-session-id": session } : HEADERS,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { status: 503, sid: null, events: [] };
  }
  const text = await res.text();
  const events: Record<string, unknown>[] = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    try {
      events.push(JSON.parse(line.slice(5)));
    } catch {
      // a keep-alive line
    }
  }
  return { status: res.status, sid: res.headers.get("mcp-session-id"), events };
}

async function stop(why: "refused" | "failed", status: number): Promise<never> {
  console.log(`kiwi search stopped: ${why} (status ${status})`);
  await sharedStore.setCached(STOP_KEY, why, why === "refused" ? REFUSED_SECONDS : FAILED_SECONDS).catch(() => {});
  throw new KiwiStop(why, STOP_TEXT[why]);
}

const refusal = (status: number) => status >= 400 && status < 500;

async function searchOnce(args: SearchArgs, fresh = false): Promise<unknown> {
  if (!session) {
    const init = await post({
      jsonrpc: "2.0",
      id: ++rpcId,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "findland", version: "0.1" } },
    });
    if (init.status !== 200) return stop(refusal(init.status) ? "refused" : "failed", init.status);
    session = init.sid ?? "none";
    await post({ jsonrpc: "2.0", method: "notifications/initialized" });
  }
  const id = ++rpcId;
  const r = await post({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: {
      name: "search-flight",
      arguments: {
        flyFrom: args.from,
        flyTo: args.to,
        departureDate: kiwiDate(args.date),
        ...(args.dateTo ? { departureDateTo: kiwiDate(args.dateTo) } : {}),
        ...(args.returnDate ? { returnDate: kiwiDate(args.returnDate) } : {}),
        adults: args.adults,
        currency: "EUR",
      },
    },
  });
  if ((r.status === 400 || r.status === 404) && !fresh) {
    // Usually a session that ended. One new session, once.
    session = null;
    return searchOnce(args, true);
  }
  if (r.status !== 200) return stop(refusal(r.status) ? "refused" : "failed", r.status);
  const reply = r.events.find((e) => e.id === id) as { result?: { content?: { type: string; text?: string }[]; isError?: boolean }; error?: { message: string } } | undefined;
  if (!reply) return stop("failed", 200);
  const text = reply.result?.content?.find((c) => c.type === "text")?.text ?? "";
  if (reply.error || reply.result?.isError) throw new Error(`Kiwi.com could not run this search: ${(reply.error?.message ?? text).slice(0, 160)}`);
  return JSON.parse(text);
}

const inflight = new Map<string, Promise<KiwiAnswer>>();

/**
 * One flight search. Throws KiwiStop when the cap is used up, Kiwi refused, or Kiwi is down: the caller
 * then says the price was not checked. A memo hit costs nothing against the cap.
 */
export async function searchFlights(args: SearchArgs, counter: Counter = defaultCounter()): Promise<KiwiAnswer> {
  const key = keyOf(args);
  const memoKey = `atlas:kiwi:memo:${key}`;
  const started = Date.now();
  if (fake()) {
    const r = Result.parse(JSON.parse(await fixture("kiwi-hel-rvn.json")));
    return { itineraries: r.itineraries, readAt: new Date().toISOString() };
  }
  const hit = await sharedStore.getCached(memoKey).catch(() => null);
  if (hit) return JSON.parse(hit) as KiwiAnswer;
  const running = inflight.get(key);
  if (running) return running;

  const job = (async () => {
    const stopped = await sharedStore.getCached(STOP_KEY).catch(() => "failed");
    if (stopped) throw new KiwiStop(stopped === "refused" ? "refused" : "failed", STOP_TEXT[stopped === "refused" ? "refused" : "failed"]);
    // Counted before the search leaves. If the counter cannot be read, no search is sent.
    const day = new Date().toISOString().slice(0, 10);
    const used = await counter.incr(`findland:atlas:kiwi:${day}`, 2 * 86_400).catch(() => DAILY_CAP + 1);
    if (used > DAILY_CAP) {
      console.log(`kiwi search not sent: daily cap of ${DAILY_CAP} reached`);
      throw new KiwiStop("cap", STOP_TEXT.cap);
    }
    try {
      const parsed = Result.safeParse(await searchOnce(args));
      if (!parsed.success) throw new Error("Kiwi.com answered in a shape we could not read.");
      const answer: KiwiAnswer = { itineraries: parsed.data.itineraries, readAt: new Date().toISOString() };
      console.log(`kiwi search ${args.from} to ${args.to} ${Date.now() - started}ms ok (${answer.itineraries.length} results, search ${used} of ${DAILY_CAP} today)`);
      await sharedStore.setCached(memoKey, JSON.stringify(answer), MEMO_SECONDS).catch(() => {});
      return answer;
    } catch (e) {
      console.log(`kiwi search ${args.from} to ${args.to} ${Date.now() - started}ms error ${(e as Error).message}`);
      throw e;
    }
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}
