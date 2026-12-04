import { randomUUID } from "node:crypto";
import type { AnswerReader } from "@/contracts/answer-reader";
import { BookingSchema, type Booking, type BookingStatus } from "@/contracts/booking";
import { BookingRequestSchema, type BookingRequest } from "@/contracts/booking-request";
import type { Door, Weekday } from "@/contracts/door";
import type { LogKind } from "@/contracts/log-event";
import { OwnerAnswerSchema, type OwnerAnswer } from "@/contracts/owner-answer";
import type { OwnerChannel } from "@/contracts/owner-channel";
import type { Store } from "@/contracts/store";
import type { WalletService } from "@/contracts/wallet-service";
import { claimMessage, FREE_BOOKINGS, freeBookingsLeft, heldReason } from "@/outreach/free-bookings";
import { demoNote, isDemoCall, isRedirected } from "@/outreach/mode";
import { chooseChannel } from "@/owner-channel/router/choose-channel";

export type FlowDeps = {
  store: Store;
  wallet: WalletService;
  channel: OwnerChannel;
  reader: AnswerReader;
  windowMs?: number;
  now?: () => Date;
};

export class FlowError extends Error {
  constructor(
    message: string,
    readonly code: "not_found" | "bad_state",
  ) {
    super(message);
  }
}

const OPEN: BookingStatus[] = ["requested", "sent_to_owner", "counter_offer"];
// A repeated idempotency key returns its booking only while that booking is still alive.
const REUSE: BookingStatus[] = [...OPEN, "confirmed", "in_window"];
const DAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TIME_ZONE = "Europe/Helsinki";

export function windowMsFromEnv(): number {
  const s = Number(process.env.BOOKING_WINDOW_SECONDS);
  return Number.isFinite(s) && s >= 0 ? s * 1000 : 20_000;
}

// Day and hour of the booking as the business sees it. A time without an offset is already local.
function localDayHour(when: string): { day: Weekday; hour: number } {
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(when);
  if (!hasOffset) {
    const [date, time] = when.split("T");
    const [y, m, d] = date.split("-").map(Number);
    return { day: DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()], hour: Number(time.slice(0, 2)) };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(when));
  const weekday = parts.find((p) => p.type === "weekday")!.value.toLowerCase().slice(0, 3) as Weekday;
  return { day: weekday, hour: Number(parts.find((p) => p.type === "hour")!.value) };
}

function refusalFor(door: Door | null, req: BookingRequest): string | null {
  if (!door) return "door not found";
  // Demo mode: the team answers for every real business, so its status and limits do not refuse the request.
  if (isDemoCall(door)) return null;
  if (door.status === "off") return "door is switched off";
  if (door.status === "paused") return "wallet empty: the door is paused until the owner tops up";
  // Unclaimed: bookable while it can be reached and has free bookings left. Checked in request().
  if (door.status === "unclaimed") return null;
  const limits = door.limits;
  if (!limits) return null;
  if (req.partySize > limits.maxPartySize) {
    return `party of ${req.partySize} is larger than the limit of ${limits.maxPartySize}`;
  }
  const { day, hour } = localDayHour(req.when);
  if (!limits.days.includes(day)) return `the owner does not take bookings on ${day}`;
  if (hour < limits.fromHour || hour >= limits.toHour) {
    return `${hour}:00 is outside the owner's hours (${limits.fromHour}:00 to ${limits.toHour}:00)`;
  }
  return null;
}

export function createBookingFlow(deps: FlowDeps) {
  const { store, wallet, channel, reader } = deps;
  const windowMs = deps.windowMs ?? windowMsFromEnv();
  const now = deps.now ?? (() => new Date());

  async function log(kind: LogKind, b: Booking, text: string) {
    await store.log({ kind, doorId: b.doorId, bookingId: b.id, text });
  }

  async function move(b: Booking, status: BookingStatus, extra: Partial<Booking> = {}, note?: string) {
    const next = BookingSchema.parse({ ...b, ...extra, status, updatedAt: now().toISOString() });
    await store.saveBooking(next);
    await log(status === "refused" ? "refusal" : "booking", next, note ? `${status}: ${note}` : status);
    return next;
  }

  async function load(id: string): Promise<Booking> {
    const b = await store.getBooking(id);
    if (!b) throw new FlowError(`booking ${id} not found`, "not_found");
    return b;
  }

  async function request(input: unknown): Promise<Booking> {
    const req = BookingRequestSchema.parse(input);
    if (req.idempotencyKey) {
      // A key whose booking ended (cancelled, declined, refused, charged) starts a new booking.
      const same = (await store.listBookings(req.doorId))
        .filter((b) => b.request.idempotencyKey === req.idempotencyKey && REUSE.includes(b.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (same) return same;
    }
    const at = now().toISOString();
    // The business is read while the new booking is written: one wait less before the owner is reached.
    const reading = store.getDoor(req.doorId);
    reading.catch(() => {});
    let b = await move(
      { id: randomUUID(), doorId: req.doorId, request: req, status: "requested", createdAt: at, updatedAt: at },
      "requested",
      {},
      `${req.what}, ${req.partySize} people, ${req.when}`,
    );

    const door = await reading;
    const refused = refusalFor(door, req);
    if (refused) return move(b, "refused", { refusedReason: refused }, refused);

    if (isDemoCall(door!)) {
      // Demo mode: never held or refused. Strangers press the button many times, the counter must not block the call.
    } else if (door!.status === "unclaimed") {
      const choice = chooseChannel(door!);
      // A business with its own online booking gets nothing from us: the tool hands its link to the assistant.
      if (choice.way === "none" && !choice.bookingLink) {
        const reason = `cannot be reached through Findland yet: ${choice.reason}`;
        return move(b, "refused", { refusedReason: reason }, reason);
      }
      if (choice.way !== "none" && freeBookingsLeft(door!) <= 0) return hold(b, door!);
    } else {
      const w = await wallet.balance(req.doorId);
      if (w.credits - w.held <= 0) {
        return move(b, "refused", { refusedReason: "wallet empty" }, "wallet empty");
      }
    }

    // Nothing goes out for a business with its own online booking, so there is nothing to label.
    const note = chooseChannel(door!).way === "none" ? undefined : demoNote(door!);
    let labelled: Promise<void> | undefined;
    if (note) {
      b = BookingSchema.parse({ ...b, demoMode: true, demoNote: note });
      // Saved while the owner is being reached. The move after the send writes the same fields again.
      labelled = store.saveBooking(b);
      labelled.catch(() => {});
    }

    try {
      const { ref, way } = await channel.send(door!, b);
      b = await move(
        b,
        "sent_to_owner",
        way ? { channel: way } : {},
        `${way ?? door!.reachBy ?? "link"} ${ref}${note ? `. ${note}` : ""}`,
      );
    } catch (e) {
      await labelled?.catch(() => {});
      await log("error", b, `owner channel failed: ${(e as Error).message}`);
    }
    return b;
  }

  // The free bookings are used: the request is held (refused with a reason) and the owner gets the claim message.
  async function hold(b: Booking, door: Door, extra: Partial<Booking> = {}): Promise<Booking> {
    const sent = isRedirected(door)
      ? "Demo mode: shown here, not sent to the business"
      : "Shown here: sending this message is not built yet";
    await log("owner", b, `Message for the owner of ${door.name}: "${claimMessage(door)}". ${sent}`);
    const reason = heldReason(door);
    return move(b, "refused", { ...extra, refusedReason: reason }, reason);
  }

  // One free booking is taken when the owner confirms. Read fresh, so two confirms cannot use the same one.
  async function spendFreeBooking(b: Booking): Promise<{ door: Door; left: number } | { door: Door | null; left: -1 }> {
    const door = await store.getDoor(b.doorId);
    if (!door) return { door, left: -1 };
    const left = freeBookingsLeft(door);
    if (left <= 0) return { door, left: -1 };
    await store.saveDoor({ ...door, freeBookingsLeft: left - 1 });
    return { door, left: left - 1 };
  }

  async function answer(id: string, input: OwnerAnswer): Promise<Booking> {
    const ans = OwnerAnswerSchema.parse(input);
    const b = await load(id);
    if (!OPEN.includes(b.status)) throw new FlowError(`booking is ${b.status}, cannot answer`, "bad_state");
    const who = b.demoMode ? "demo mode: the Findland team answered, not the business. It" : "owner";
    await log("owner", b, `${who} said ${ans.kind}${ans.said ? `: "${ans.said}"` : ""}`);

    if (ans.kind === "no") return move(b, "declined", { ownerAnswer: ans });
    if (ans.kind === "other_time") return move(b, "counter_offer", { ownerAnswer: ans }, ans.otherTime);

    const door = await store.getDoor(b.doorId);
    let paidBy: "free" | "credits" = "credits";
    if (door && isDemoCall(door)) {
      // Demo mode: the team answered. Nothing is charged and nothing is held. The counter still runs for
      // the card while free bookings are left, and never blocks.
      paidBy = "free";
      const left = freeBookingsLeft(door);
      if (left > 0) await store.saveDoor({ ...door, freeBookingsLeft: left - 1 });
      await log("wallet", b, "demo mode: answered by the Findland team, nothing charged");
    } else if (door?.status === "unclaimed") {
      const used = await spendFreeBooking(b);
      if (used.left < 0) return hold(b, door, { ownerAnswer: ans });
      paidBy = "free";
      await log(
        "wallet",
        b,
        `free booking ${FREE_BOOKINGS - used.left} of ${FREE_BOOKINGS} used, nothing charged. ${used.left} free ${used.left === 1 ? "booking" : "bookings"} left`,
      );
    } else {
      const held = await wallet.hold(b.doorId, b.id);
      if (!held.ok) return move(b, "refused", { ownerAnswer: ans, refusedReason: "wallet empty" }, "wallet empty");
      await log("wallet", b, "1 credit held");
    }
    const confirmed = await move(b, "confirmed", { ownerAnswer: ans, paidBy });
    const windowEndsAt = new Date(now().getTime() + windowMs).toISOString();
    return move(confirmed, "in_window", { windowEndsAt }, `window ends ${windowEndsAt}`);
  }

  async function answerSaid(id: string, said: string): Promise<Booking> {
    const b = await load(id);
    return answer(id, await reader.read(said, b.request));
  }

  async function cancel(id: string): Promise<Booking> {
    const b = await settleIfDue(await load(id));
    if (b.status === "cancelled") return b;
    if (b.status === "in_window" || b.status === "confirmed") {
      if (b.paidBy === "free") {
        const door = await store.getDoor(b.doorId);
        if (door?.status === "unclaimed") {
          const left = Math.min(FREE_BOOKINGS, freeBookingsLeft(door) + 1);
          await store.saveDoor({ ...door, freeBookingsLeft: left });
          await log("wallet", b, `free booking given back, ${left} left`);
        }
        return move(b, "cancelled");
      }
      await wallet.release(b.doorId, b.id);
      await log("wallet", b, "hold released, wallet unchanged");
      return move(b, "cancelled");
    }
    if (OPEN.includes(b.status)) return move(b, "cancelled");
    throw new FlowError(`booking is ${b.status}, cannot cancel`, "bad_state");
  }

  async function settleIfDue(b: Booking): Promise<Booking> {
    if (b.status !== "in_window" || !b.windowEndsAt) return b;
    if (now().getTime() < new Date(b.windowEndsAt).getTime()) return b;
    if (b.paidBy === "free") {
      await log("wallet", b, "free booking kept: nothing charged");
      return move(b, "charged", { chargeId: `free-${b.id}` }, "free booking, no fee");
    }
    const charge = await wallet.charge(b.doorId, b.id);
    await log("wallet", b, charge.alreadyCharged ? `already charged ${charge.chargeId}` : `1 credit charged ${charge.chargeId}`);
    return move(b, "charged", { chargeId: charge.chargeId });
  }

  async function settle(id: string): Promise<Booking> {
    return settleIfDue(await load(id));
  }

  async function settleDue(): Promise<Booking[]> {
    const open = (await store.listBookings()).filter((b) => b.status === "in_window");
    return Promise.all(open.map(settleIfDue));
  }

  // Reading a booking also settles it when the window is over, so polling is enough on serverless.
  async function get(id: string): Promise<Booking> {
    return settleIfDue(await load(id));
  }

  return { request, answer, answerSaid, cancel, settle, settleDue, get };
}

export type BookingFlow = ReturnType<typeof createBookingFlow>;
