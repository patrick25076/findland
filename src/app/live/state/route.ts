import { connection, type NextRequest } from "next/server";
import type { Booking } from "@/contracts/booking";
import type { LogEvent } from "@/contracts/log-event";
import { plainWords, type Activity, type Dot, type LiveState, type LogLine } from "@/app/live/live-state";
import { HUSKY_DOOR_ID } from "@/demo-husky/farm";
import { getBoatFill } from "@/owner-channel/form/boat-fill";
import type { FormFillView } from "@/app/live/live-state";
import { liveServices } from "@/app/live/services";
import { logoOf, placeDoor, readTown, townSlug, type MapDoor } from "@/app/live/town-file";
import { withTownLine } from "@/register/town-lines";
import { funnelWords, townFunnel } from "@/town/funnel";
import { reachWords } from "@/outreach/words";
import { publicLiveState } from "@/safety/live-redact";
import { stageAllowedRequest } from "@/safety/stage-key";

const ASKED_MS = 6_000;
const WAITING = new Set<Booking["status"]>(["requested", "sent_to_owner", "counter_offer"]);

export async function GET(req: NextRequest) {
  await connection();
  const { store, wallet, flow } = liveServices();
  const slug = townSlug(req.nextUrl.searchParams.get("town"));
  const wantFocus = req.nextUrl.searchParams.get("focus");

  await flow.settleDue().catch((e) => console.log(`live settleDue error ${(e as Error).message}`));

  const [town, stored, bookings, events] = await Promise.all([
    readTown(slug),
    store.listDoors(),
    store.listBookings(),
    store.listLog(200),
  ]);

  const doors = new Map<string, MapDoor>(town.doors.map((d) => [d.id, d]));
  for (const d of stored) doors.set(d.id, { ...doors.get(d.id), ...d });
  for (const [id, d] of doors) doors.set(id, withTownLine(d));
  const all = [...doors.values()];

  const centre =
    town.centre ??
    (town.doors.length
      ? ([
          town.doors.reduce((s, d) => s + (d.lat ?? 0), 0) / town.doors.length,
          town.doors.reduce((s, d) => s + (d.lng ?? 0), 0) / town.doors.length,
        ] as [number, number])
      : null);

  const now = Date.now();
  const latest = new Map<string, Booking>();
  for (const b of bookings) {
    const prev = latest.get(b.doorId);
    if (!prev || prev.updatedAt < b.updatedAt) latest.set(b.doorId, b);
  }
  const askedAt = new Map<string, number>();
  for (const e of events) {
    if (e.doorId && e.kind === "tool_call") askedAt.set(e.doorId, Date.parse(e.at));
  }

  const activity = (id: string): Activity => {
    const b = latest.get(id);
    if (b && WAITING.has(b.status)) return "waiting";
    if (b && b.status === "in_window") return "confirmed";
    if (now - (askedAt.get(id) ?? 0) < ASKED_MS) return "asked";
    return "idle";
  };

  const dots: Dot[] = centre
    ? all.map((d) => ({
        id: d.id,
        name: d.name,
        ...placeDoor(d, centre),
        bookable: reachWords(d).bookable,
        activity: activity(d.id),
      }))
    : [];

  const lastDoorEvent = [...events].reverse().find((e) => e.doorId && doors.has(e.doorId));
  const focusId =
    (wantFocus && doors.has(wantFocus) ? wantFocus : null) ??
    lastDoorEvent?.doorId ??
    // Nothing has happened yet: the husky farm of the stage booking is the business on screen.
    (doors.has(HUSKY_DOOR_ID) ? HUSKY_DOOR_ID : undefined) ??
    all.find((d) => d.status === "claimed")?.id ??
    all[0]?.id;
  const focusDoor = focusId ? doors.get(focusId) : undefined;

  // A tool call is logged when it returns, after the booking events it caused. Show it before them.
  const ordered: LogEvent[] = [...events];
  for (let i = 1; i < ordered.length; i++) {
    const e = ordered[i];
    if (e.kind !== "tool_call" || !e.doorId) continue;
    let j = i;
    while (
      j > 0 &&
      ordered[j - 1].kind !== "tool_call" &&
      ordered[j - 1].doorId === e.doorId &&
      Date.parse(e.at) - Date.parse(ordered[j - 1].at) < 3000
    ) {
      j--;
    }
    if (j < i) ordered.splice(j, 0, ...ordered.splice(i, 1));
  }

  const log: LogLine[] = [];
  for (const e of ordered.reverse()) {
    const text = plainWords(e, e.doorId ? doors.get(e.doorId)?.name : undefined);
    const top = log[log.length - 1];
    if (top && top.text === text) top.count += 1;
    else log.push({ at: e.at, kind: e.kind, text, count: 1 });
    if (log.length >= 40) break;
  }

  const focusBooking = focusDoor
    ? (bookings
        .filter((b) => b.doorId === focusDoor.id && b.status === "in_window")
        .sort((a, b) => (a.windowEndsAt ?? "").localeCompare(b.windowEndsAt ?? ""))[0] ??
      latest.get(focusDoor.id) ??
      null)
    : null;
  let form: FormFillView | undefined;
  const formBooking = all
    .filter((d) => d.formOn)
    .map((d) => latest.get(d.id))
    .filter((b): b is Booking => Boolean(b))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (formBooking) {
    const fill = await getBoatFill(formBooking.id).catch(() => null);
    if (fill) {
      const shot = (kind: "before" | "after" | "video") =>
        fill.files.includes(kind) ? `/api/form/shot?bookingId=${encodeURIComponent(fill.bookingId)}&kind=${kind}` : undefined;
      form = {
        bookingId: fill.bookingId,
        doorName: doors.get(formBooking.doorId)?.name ?? "",
        status: fill.status,
        startedAt: fill.startedAt,
        liveUrl: fill.status === "running" ? fill.liveUrl : undefined,
        seconds: fill.ms === undefined ? undefined : Math.round(fill.ms / 100) / 10,
        reason: fill.reason,
        before: shot("before"),
        after: shot("after"),
        video: shot("video"),
      };
    }
  }

  const townName = town.doors[0]?.town ?? slug.charAt(0).toUpperCase() + slug.slice(1);
  const funnel = townFunnel(all);
  const state: LiveState = {
    now: new Date(now).toISOString(),
    town: townName,
    centre,
    dots,
    funnel: { ...funnel, words: funnelWords(townName, funnel) },
    focus: focusDoor
      ? {
          door: { ...focusDoor, logo: logoOf(focusDoor) },
          wallet: await wallet.balance(focusDoor.id),
          booking: focusBooking,
          reach: reachWords(focusDoor),
        }
      : null,
    form,
    log,
  };
  // sec1: only a browser with the stage key (the big screen) sees names, booking ids, the call text and the form proof.
  return Response.json(stageAllowedRequest(req) ? state : publicLiveState(state), { headers: { "cache-control": "no-store" } });
}
