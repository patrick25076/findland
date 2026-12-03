import { randomUUID } from "node:crypto";
import { z } from "zod";
import { BookingSchema, type Booking, type BookingStatus } from "@/contracts/booking";
import { BookingRequestSchema } from "@/contracts/booking-request";
import type { Door, Weekday } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import type { WalletService } from "@/contracts/wallet-service";
import type { DoorBuilder } from "@/contracts/door-builder";
import { fakes } from "@/fakes/instances";

// The five tools, as plain functions. The MCP route and the /chat page both call these.

export type ToolServices = {
  store: Store;
  wallet: WalletService;
  channel: OwnerChannel;
  doorBuilder: DoorBuilder;
};

export const defaultServices = (): ToolServices => fakes;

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
    .describe("Any unique string for this request. Sending the same key again returns the same booking"),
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
  if (door.status === "paused" || door.status === "off") return "The owner has switched this door off.";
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
    limits: door.limits,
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
    request: b.request,
    ownerAnswer: b.ownerAnswer,
    reason: b.refusedReason,
    cancelUntil: b.status === "in_window" ? b.windowEndsAt : undefined,
    nextStep: NEXT_STEP[b.status],
  };
}

async function save(s: ToolServices, b: Booking, status: BookingStatus, extra: Partial<Booking> = {}) {
  const next = BookingSchema.parse({ ...b, ...extra, status, updatedAt: new Date().toISOString() });
  await s.store.saveBooking(next);
  await s.store.log({
    kind: status === "refused" ? "refusal" : "booking",
    doorId: next.doorId,
    bookingId: next.id,
    text: status === "refused" ? `refused: ${next.refusedReason}` : status,
  });
  return next;
}

function words(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
}

export async function findBusinesses(input: z.infer<typeof FindInput>, s = defaultServices()) {
  const search = [input.query, input.town].filter(Boolean).join(" ");
  const built = await s.doorBuilder.find(search, 5).catch((e: unknown) => {
    console.log(`doorBuilder find "${search}" error ${String(e)}`);
    return [] as Door[];
  });
  for (const d of built) if (!(await s.store.getDoor(d.id))) await s.store.saveDoor(d);

  const all = await s.store.listDoors();
  const q = words(search);
  const town = input.town?.toLowerCase();
  const builtIds = new Set(built.map((d) => d.id));
  const scored = all
    .filter((d) => !town || d.town.toLowerCase() === town)
    .map((d) => {
      const hay = words([d.name, d.town, ...d.offers.map((o) => o.name), ...d.facts.map((f) => f.value)].join(" "));
      const score = q.filter((w) => hay.some((h) => h.startsWith(w) || w.startsWith(h))).length + (builtIds.has(d.id) ? 1 : 0);
      return { d, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const results = [];
  for (const { d } of scored) {
    const why = await whyNotBookable(s, d, input.partySize, input.when);
    results.push({ ...doorView(d), canBook: why === null, whyNot: why ?? undefined });
  }
  return { count: results.length, businesses: results };
}

export async function getDoor(input: z.infer<typeof DoorIdInput>, s = defaultServices()) {
  const door = await s.store.getDoor(input.doorId);
  if (!door) return { error: `No door with id ${input.doorId}. Use find_businesses first.` };
  const why = await whyNotBookable(s, door);
  return { ...doorView(door), canBook: why === null, whyNot: why ?? undefined };
}

export async function requestBooking(input: z.infer<typeof RequestInput>, s = defaultServices()) {
  const req = BookingRequestSchema.parse(input);
  const door = await s.store.getDoor(req.doorId);
  if (!door) return { error: `No door with id ${req.doorId}. Use find_businesses first.` };

  if (req.idempotencyKey) {
    const same = (await s.store.listBookings(req.doorId)).find((b) => b.request.idempotencyKey === req.idempotencyKey);
    if (same) return bookingView(same);
  }

  const now = new Date().toISOString();
  let b = await save(
    s,
    { id: randomUUID(), doorId: req.doorId, request: req, status: "requested", createdAt: now, updatedAt: now },
    "requested",
  );
  const why = await whyNotBookable(s, door, req.partySize, req.when);
  if (why) return bookingView(await save(s, b, "refused", { refusedReason: why }));

  try {
    const t0 = Date.now();
    const sent = await s.channel.send(door, b);
    console.log(`ownerChannel send ${b.id} ${Date.now() - t0}ms ok ${sent.ref}`);
    b = await save(s, b, "sent_to_owner");
  } catch (e) {
    console.log(`ownerChannel send ${b.id} error ${String(e)}`);
    b = await save(s, b, "refused", { refusedReason: "The owner could not be reached. Contact them directly." });
  }
  return bookingView(b);
}

export async function getBooking(input: z.infer<typeof BookingIdInput>, s = defaultServices()) {
  const b = await s.store.getBooking(input.bookingId);
  if (!b) return { error: `No booking with id ${input.bookingId}.` };
  return bookingView(b);
}

export async function cancelBooking(input: z.infer<typeof BookingIdInput>, s = defaultServices()) {
  const b = await s.store.getBooking(input.bookingId);
  if (!b) return { error: `No booking with id ${input.bookingId}.` };
  if (b.status === "cancelled") return bookingView(b);
  if (["charged", "declined", "refused", "counter_offer"].includes(b.status)) {
    return { ...bookingView(b), error: `Cannot cancel a booking that is ${b.status}.` };
  }
  if (b.status === "in_window" && b.windowEndsAt && Date.parse(b.windowEndsAt) < Date.now()) {
    return { ...bookingView(b), error: "The cancel window has ended." };
  }
  await s.wallet.release(b.doorId, b.id);
  return bookingView(await save(s, b, "cancelled"));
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
