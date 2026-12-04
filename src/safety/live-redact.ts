import { createHash } from "node:crypto";
import type { LiveState, LogLine } from "@/app/live/live-state";

// /live/state is read by anyone who opens /live. A browser with the stage key (the big screen) gets all of it.
// Everyone else gets the same screen without what belongs to a person or opens a door:
// - the guest's name becomes its first letter
// - the booking id becomes a hash, so it cannot be used to read, cancel or answer the booking
// - what the owner said on the phone, the retry key and the owner's private contact are left out
// - the address of the cloud browser's desktop and the screenshots of the filled form are left out
// - a log line keeps what happened, not what a traveller typed

const hashId = (id: string) => `hidden-${createHash("sha256").update(`live|${id}`).digest("hex").slice(0, 12)}`;
const initial = (name: string | undefined) => {
  const first = (name ?? "").trim().charAt(0);
  return first ? `${first.toUpperCase()}.` : "A guest";
};

const KEEP_KINDS = new Set(["tool_call", "booking", "refusal", "wallet", "door"]);

function publicLine(line: LogLine): LogLine | null {
  if (!KEEP_KINDS.has(line.kind)) return null;
  let text = line.text;
  // 'An assistant searched: "what the traveller typed" in Rovaniemi · Name' keeps only what happened and where.
  if (line.kind === "tool_call") text = text.replace(/: "[\s\S]*?"(?: in [^·]*)?(?= \(failed\)| ·|$)/, "");
  // "New booking request: husky safari, Sat 11:00, 2 people, Anna · Farm" keeps the status and the business.
  if (line.kind === "booking" || line.kind === "refusal") {
    const where = text.includes(" · ") ? text.slice(text.lastIndexOf(" · ")) : "";
    const head = text.slice(0, text.length - where.length);
    const cut = head.search(/[:.] /);
    text = (cut > 0 ? head.slice(0, cut) : head) + where;
  }
  return { ...line, text: text.slice(0, 200) };
}

export function publicLiveState(state: LiveState): LiveState {
  const focus = state.focus
    ? {
        ...state.focus,
        door: { ...state.focus.door, ownerContact: undefined },
        booking: state.focus.booking
          ? {
              ...state.focus.booking,
              id: hashId(state.focus.booking.id),
              request: { ...state.focus.booking.request, guestName: initial(state.focus.booking.request.guestName), idempotencyKey: undefined },
              ownerAnswer: state.focus.booking.ownerAnswer ? { ...state.focus.booking.ownerAnswer, said: undefined } : undefined,
              transcript: undefined,
              chargeId: undefined,
              jobValueCents: undefined,
            }
          : null,
      }
    : null;
  const form = state.form
    ? { ...state.form, bookingId: hashId(state.form.bookingId), liveUrl: undefined, before: undefined, after: undefined, video: undefined }
    : undefined;
  const log: LogLine[] = [];
  for (const line of state.log) {
    const next = publicLine(line);
    if (!next) continue;
    const top = log[log.length - 1];
    if (top && top.text === next.text && top.kind === next.kind) top.count += next.count;
    else log.push(next);
  }
  return { ...state, focus, form, log } as LiveState;
}
