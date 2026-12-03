import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { LogEvent } from "@/contracts/log-event";
import type { Wallet } from "@/contracts/wallet";
import type { FunnelWords, TownFunnel } from "@/town/funnel";
import type { ReachWords } from "@/outreach/words";

export type Activity = "idle" | "asked" | "waiting" | "confirmed";

export type Dot = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  bookable: boolean;
  activity: Activity;
};

export type LogLine = { at: string; kind: LogEvent["kind"]; text: string; count: number };

// A browser filling the business's web form for the booking in focus (the form channel).
export type FormFillView = {
  bookingId: string;
  doorName: string;
  status: "starting" | "running" | "done" | "needs_human" | "error";
  startedAt: string;
  // The boat machine's desktop. Present only while the browser is working.
  liveUrl?: string;
  seconds?: number;
  reason?: string;
  before?: string;
  after?: string;
  video?: string;
};

export type LiveState = {
  now: string;
  town: string;
  centre: [number, number] | null;
  dots: Dot[];
  // Found, phone/email/form only, online system, claimed. Missing on an older server.
  funnel?: TownFunnel & { words: FunnelWords };
  // reach: how the business in focus is reached, its free bookings and the demo mode line. Missing on an older server.
  focus: { door: Door & { logo?: string }; wallet: Wallet; booking: Booking | null; reach?: ReachWords } | null;
  // The newest browser form fill, whatever business is in focus.
  form?: FormFillView;
  log: LogLine[];
};

const TOOL_WORDS: Record<string, string> = {
  find_businesses: "An assistant searched for businesses",
  get_door: "An assistant read the business card",
  request_booking: "An assistant asked to book",
  get_booking: "An assistant checked the booking",
  cancel_booking: "An assistant cancelled the booking",
  compare_offers: "An assistant compared every business of one kind",
};

const STATUS_WORDS: Record<string, string> = {
  requested: "New booking request",
  sent_to_owner: "Sent to the owner",
  confirmed: "Owner confirmed",
  declined: "Owner declined",
  counter_offer: "Owner offered another time",
  in_window: "Booked. Cancel window running",
  charged: "Window over. Booking fee taken",
  cancelled: "Cancelled in time. Wallet unchanged",
  refused: "Refused",
};

function helsinkiTime(iso: string): string {
  const local = !/(Z|[+-]\d{2}:?\d{2})$/.test(iso);
  const d = new Date(local ? `${iso}Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: local ? "UTC" : "Europe/Helsinki",
  }).format(d);
}

export function plainWords(e: LogEvent, doorName?: string): string {
  const where = doorName ? ` · ${doorName}` : "";
  if (e.kind === "tool_call") {
    const m = e.text.match(/^(\w+)\(([\s\S]*)\) (ok|error)$/);
    if (!m) return e.text + where;
    const [, tool, args, ok] = m;
    let detail = "";
    try {
      const a = JSON.parse(args) as { query?: string; town?: string };
      if (a.query) detail = `: "${a.query}"${a.town ? ` in ${a.town}` : ""}`;
    } catch {}
    return `${TOOL_WORDS[tool] ?? tool}${detail}${ok === "error" ? " (failed)" : ""}${where}`;
  }
  if (e.kind === "booking" || e.kind === "refusal") {
    const m = e.text.match(/^(\w+)(?::\s*([\s\S]*))?$/);
    if (m && STATUS_WORDS[m[1]]) {
      const [, status, note] = m;
      let extra = "";
      if (status === "refused" && note) extra = `: ${note}`;
      if (status === "charged" && note?.startsWith("free booking")) return `Window over. Free booking, no fee taken${where}`;
      const demo = status === "sent_to_owner" ? note?.match(/demo mode: .*$/) : null;
      if (demo) extra = `. ${demo[0].charAt(0).toUpperCase()}${demo[0].slice(1)}`;
      if (status === "requested" && note) {
        extra = `: ${note.replace(/(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)/, (t) => helsinkiTime(t))}`;
      }
      return `${STATUS_WORDS[status]}${extra}${where}`;
    }
  }
  // The flow logs "1 credit" whatever the door's fee; the wallet's own line carries the real number.
  if (e.kind === "wallet" && e.text.startsWith("1 credit charged")) return `Booking fee taken from the wallet${where}`;
  if (e.kind === "wallet" && e.text === "1 credit held") return `Booking fee held until the cancel window ends${where}`;
  return e.text + where;
}
