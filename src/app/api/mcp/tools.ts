import { z } from "zod";
import type { Booking, BookingStatus } from "@/contracts/booking";
import { BookingRequestSchema } from "@/contracts/booking-request";
import type { Door, Weekday } from "@/contracts/door";
import type { AnswerReader } from "@/contracts/answer-reader";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import type { WalletService } from "@/contracts/wallet-service";
import type { DoorBuilder } from "@/contracts/door-builder";
import { getServices, isReal } from "@/services";
import { createBookingFlow, FlowError } from "@/flow/booking-flow";
import { fastFind, type FindCache } from "@/find/fast-find";
import { sharedStore } from "@/store/shared";
import { steadyFor } from "@/keenable/time-machine/steady";
import { chooseChannel } from "@/owner-channel/router/choose-channel";

// The five tools, as plain functions. The MCP route and the /chat page both call these.

export type ToolServices = {
  store: Store;
  wallet: WalletService;
  channel: OwnerChannel;
  reader: AnswerReader;
  doorBuilder: DoorBuilder;
  cache?: FindCache;
};

export const defaultServices = (): ToolServices => getServices();

const flowFor = (s: ToolServices) => createBookingFlow(s);

export const FindInput = z.object({
  query: z.string().min(1).describe('What the guest needs, e.g. "plumber leaking pipe" or "husky safari"'),
  town: z.string().optional().describe("Town in Finland, e.g. Rovaniemi"),
  when: z.string().optional().describe("ISO date-time the guest wants, e.g. 2026-12-04T09:00"),
  partySize: z.number().int().positive().optional().describe("Number of people"),
});

export const DoorIdInput = z.object({
  doorId: z.string().describe("Door id from find_businesses"),
});

export const RequestInput = BookingRequestSchema.extend({
  doorId: z.string().describe("Door id from find_businesses"),
  what: z.string().min(1).describe("The service, in the business's own words from the door's offers"),
  when: z.iso
    .datetime({ offset: true, local: true })
    .describe("ISO date-time in Finnish local time, e.g. 2026-12-04T09:00"),
  partySize: z.number().int().positive().describe("Number of people (1 for a home visit)"),
  guestName: z.string().min(1).describe("The guest's name, asked from the user"),
  idempotencyKey: z
    .string()
    .optional()
    .describe("Any unique string for this request. Sending the same key again returns the same booking while it is open. After it ended, the key starts a new one"),
});

export const BookingIdInput = z.object({
  bookingId: z.string().describe("Booking id from request_booking"),
});

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function helsinkiTime(when: string): { day: Weekday; hour: number; minute: number } | null {
  const local = when.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(when);
  if (local && !hasOffset) {
    const [, y, mo, d, h, mi] = local.map(Number);
    return { day: WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()], hour: h, minute: mi };
  }
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: get("weekday").toLowerCase().slice(0, 3) as Weekday, hour: Number(get("hour")), minute: Number(get("minute")) };
}

async function whyNotBookable(
  s: ToolServices,
  door: Door,
  partySize?: number,
  when?: string,
): Promise<string | null> {
  if (door.status === "unclaimed") return "The owner has not claimed this door yet. Facts only: contact them directly.";
  if (door.status === "off") return "The owner has switched this door off.";
  if (door.status === "paused") return "This business cannot take requests through us right now. Contact them directly.";
  const w = await s.wallet.balance(door.id);
  if (w.credits - w.held <= 0) return "This business cannot take requests through us right now. Contact them directly.";
  const lim = door.limits;
  if (lim && partySize && partySize > lim.maxPartySize) {
    return `The owner takes at most ${lim.maxPartySize} people per booking.`;
  }
  if (lim && when) {
    const t = helsinkiTime(when);
    if (!t) return "The time could not be read.";
    if (!lim.days.includes(t.day)) return `The owner takes bookings only on ${lim.days.join(", ")}.`;
    if (t.hour < lim.fromHour || t.hour >= lim.toHour) {
      return `The owner takes bookings only between ${lim.fromHour}:00 and ${lim.toHour}:00.`;
    }
  }
  return null;
}

// Optional: what two kept copies of the home page both say (Keenable Time Machine). Missing when they do not support it.
function steadyView(door: Door) {
  const s = steadyFor(door);
  if (!s) return undefined;
  const base = process.env.APP_URL ?? "https://findland.app";
  return {
    line: s.line,
    samePhone: s.phone,
    sameOffers: s.offers,
    monthsApart: s.monthsApart,
    sources: s.sources.map((x) => ({ label: x.label, url: `${base}${x.href}` })),
  };
}

// The way a request really goes. The router may choose a call, but the voice agent runs only when
// USE_REAL_VOICE is on: without it the confirm link is used, so "link" is what we say.
function reachOf(door: Door): "link" | "call" | "form" | undefined {
  const { way } = chooseChannel(door);
  if (way === "none") return undefined;
  return way === "call" && !isReal("channel") ? "link" : way;
}

function doorView(door: Door) {
  return {
    doorId: door.id,
    name: door.name,
    town: door.town,
    website: door.website,
    offers: door.offers,
    hours: door.hours,
    phone: door.phone,
    email: door.email,
    takesBookingsBy: door.bookingMethod,
    // How a request sent through us reaches the owner: link, call or form. Missing when nothing is sent.
    requestsReachBy: reachOf(door),
    // Same value under the name the connector's cards read.
    reachBy: reachOf(door),
    claimed: door.status === "claimed",
    // Only for a business that already has its own online booking: book there, we send nothing.
    bookingLink: chooseChannel(door).bookingLink,
    limits: door.limits,
    steady: steadyView(door),
    facts: door.facts.map((f) => ({ about: f.about, value: f.value, source: f.sourceUrl, readAt: f.readAt })),
  };
}

const NEXT_STEP: Partial<Record<BookingStatus, string>> = {
  requested: "Waiting for the owner. Call get_booking again in about 10 seconds.",
  sent_to_owner: "The owner has the request. Call get_booking again in about 10 seconds.",
  confirmed: "Confirmed by the owner. Tell the guest.",
  in_window: "Confirmed by the owner. The guest can still cancel for a short while with cancel_booking.",
  charged: "Confirmed and final.",
  declined: "The owner said no. Offer to try another business from find_businesses.",
  counter_offer: "The owner proposed another time (ownerAnswer.otherTime). Ask the guest, then make a new request_booking.",
  cancelled: "Cancelled. Nothing more to do.",
  refused: "Refused (see reason). Tell the guest and offer the business's own phone or email.",
};

function bookingView(b: Booking) {
  return {
    bookingId: b.id,
    doorId: b.doorId,
    status: b.status,
    charged: b.status === "charged",
    // The way the request went, stored on the booking when it was sent. Missing when nothing was sent.
    channel: b.channel,
    request: b.request,
    ownerAnswer: b.ownerAnswer,
    reason: b.refusedReason,
    cancelUntil: b.status === "in_window" ? b.windowEndsAt : undefined,
    nextStep: NEXT_STEP[b.status],
  };
}

export async function findBusinesses(input: z.infer<typeof FindInput>, s = defaultServices()) {
  const found = await fastFind(input, { store: s.store, doorBuilder: s.doorBuilder, cache: s.cache ?? sharedStore });

  // Doors the assistant can book come first, then the best match. Between equal matches the one whose
  // kept copies show the same phone or offers months apart goes first. Position cannot be bought.
  const checked = await Promise.all(
    found.map(async (f) => ({ ...f, why: await whyNotBookable(s, f.door, input.partySize, input.when) })),
  );
  const top = checked
    .sort(
      (a, b) =>
        Number(b.why === null) - Number(a.why === null) ||
        b.score - a.score ||
        Number(Boolean(steadyFor(b.door))) - Number(Boolean(steadyFor(a.door))),
    )
    .slice(0, 5);

  // A door that so far lived only in the town file or a live build goes into the store,
  // so get_door, request_booking and the claim page can read it.
  await Promise.all(
    top
      .filter((f) => !f.inStore)
      .map((f) => s.store.saveDoor(f.door).catch((e: unknown) => console.log(`find saveDoor ${f.door.id} error ${String(e)}`))),
  );

  const results = top.map(({ door, why }) => ({ ...doorView(door), canBook: why === null, whyNot: why ?? undefined }));
  return { count: results.length, businesses: results };
}

export async function getDoor(input: z.infer<typeof DoorIdInput>, s = defaultServices()) {
  const door = await s.store.getDoor(input.doorId);
  if (!door) return { error: `No door with id ${input.doorId}. Use find_businesses first.` };
  const why = await whyNotBookable(s, door);
  return { ...doorView(door), canBook: why === null, whyNot: why ?? undefined };
}

export async function requestBooking(input: z.infer<typeof RequestInput>, s = defaultServices()) {
  const b = await flowFor(s).request(input);
  const door = await s.store.getDoor(b.doorId).catch(() => null);
  const choice = door ? chooseChannel(door) : undefined;
  if (b.status === "requested") {
    if (choice?.bookingLink) {
      return {
        ...bookingView(b),
        bookingLink: choice.bookingLink,
        error: "This business already takes bookings online. Nothing was sent. Give the guest the booking link.",
      };
    }
    return { ...bookingView(b), error: "The owner could not be reached. Contact them directly." };
  }
  const sentBy = b.status === "sent_to_owner" && door ? (b.channel ?? reachOf(door)) : undefined;
  return { ...bookingView(b), sentBy };
}

async function withBooking(id: string, fn: (id: string) => Promise<Booking>) {
  try {
    return bookingView(await fn(id));
  } catch (e) {
    if (e instanceof FlowError) return { error: e.code === "not_found" ? `No booking with id ${id}.` : e.message };
    throw e;
  }
}

export async function getBooking(input: z.infer<typeof BookingIdInput>, s = defaultServices()) {
  return withBooking(input.bookingId, flowFor(s).get);
}

export async function cancelBooking(input: z.infer<typeof BookingIdInput>, s = defaultServices()) {
  return withBooking(input.bookingId, flowFor(s).cancel);
}

export async function logToolCall(s: ToolServices, tool: string, args: unknown, ms: number, ok: boolean) {
  const a = args as { doorId?: string; bookingId?: string };
  console.log(`mcp ${tool} ${ms}ms ${ok ? "ok" : "error"}`);
  await s.store.log({
    kind: "tool_call",
    doorId: a?.doorId,
    bookingId: a?.bookingId,
    text: `${tool}(${JSON.stringify(args)}) ${ok ? "ok" : "error"}`,
  });
}
