"use client";

import { steadyFor } from "@/keenable/time-machine/steady";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Booking } from "@/contracts/booking";
import type { Dot, FormFillView, LiveState, LogLine } from "@/app/live/live-state";
import { reachLine } from "@/owner-channel/router/choose-channel";
import { TownMap } from "@/app/live/town-map";
import { REGISTERED, registeredLine } from "@/register/line";
import { TonightStrip } from "@/tonight/strip";
import { TownFactsLine } from "@/opendata/town-facts-line";
import { UsageLine } from "@/stats/usage-line";
import { ComparePanel } from "@/compare/compare-panel";
import { CheckDateBox } from "@/availability/check-date-box";
import { PixelSky } from "@/app/live/pixel-sky";
import "@/app/live/live.css";

type Built = { town: string; dots: Dot[]; note: string; running: boolean };

// The address does not change while the screen is open, so there is nothing to subscribe to.
const noSubscribe = () => () => {};
const askedToBuild = () => new URLSearchParams(window.location.search).has("build");

export function LiveScreen() {
  const [state, setState] = useState<LiveState | null>(null);
  const [offline, setOffline] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  const [clock, setClock] = useState(0);
  // The town builder shows only with ?build, so it never covers the map on stage. Off on the server render.
  const canBuild = useSyncExternalStore(noSubscribe, askedToBuild, () => false);
  const [skew, setSkew] = useState(0);
  const town = useRef<string | null>(null);

  useEffect(() => {
    town.current = new URLSearchParams(window.location.search).get("town");
  }, []);

  useEffect(() => {
    let stop = false;
    let busy = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const q = new URLSearchParams();
        if (town.current) q.set("town", town.current);
        if (focus) q.set("focus", focus);
        const res = await fetch(`/live/state?${q}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
        if (!res.ok) throw new Error(String(res.status));
        const s = (await res.json()) as LiveState;
        if (stop) return;
        setSkew(Date.parse(s.now) - Date.now());
        setState(s);
        setOffline(false);
      } catch {
        if (!stop) setOffline(true);
      } finally {
        busy = false;
      }
    };
    poll();
    const t = setInterval(poll, 1000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [focus]);

  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  const pick = useCallback((id: string) => setFocus(id), []);

  const showBuilt = built && built.dots.length > 0;
  const dots = showBuilt ? built.dots : (state?.dots ?? []);
  const townName = showBuilt ? built.town : (state?.town ?? "…");
  // A town built live on stage has no funnel yet: it keeps the short sentence.
  const funnel = showBuilt ? undefined : state?.funnel;

  return (
    <div className="fixed inset-0 grid auto-rows-max grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(360px,30vw)] md:grid-rows-[auto_auto_minmax(0,1fr)_minmax(220px,32vh)] md:overflow-hidden live-root font-sans">
      <PixelSky className="live-sky-back" strength={0.8} />
      <header className="live-head flex flex-col items-start gap-4 md:col-span-2 md:flex-row md:items-center md:justify-between md:gap-6 live-panel">
        <PixelSky strength={1.1} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-frost.png" alt="FindLand" className="relative h-8 w-auto shrink-0" />
        {funnel ? (
          <div className="relative min-w-0 flex-1">
            <h1 className="live-display text-[clamp(1.4rem,2.3vw,2.6rem)] leading-tight">
              <span className="tabular-nums text-[#bdefd9]">{funnel.bookable}</span> {funnel.bookable === 1 ? "business" : "businesses"} in {townName} can be
              booked through AI assistants.
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              {funnel.words.reach} {funnel.words.email} {funnel.words.found}
            </p>
          </div>
        ) : (
          <h1 className="live-display relative min-w-0 flex-1 text-[clamp(1.4rem,2.3vw,2.6rem)] leading-tight">
            <span className="tabular-nums">{dots.length}</span> {dots.length === 1 ? "business" : "businesses"} in {townName} can now be found by AI
            assistants.
          </h1>
        )}
        <span className={`relative flex shrink-0 items-center gap-2 text-sm ${offline ? "text-[#ff8a66]" : "text-[#bdefd9]"}`}>
          {!offline && <i className="live-ring scale-75" />}
          {offline ? "Connection lost, retrying" : "Live"}
        </span>
      </header>

      <div className="md:col-span-2 live-panel">
        <TonightStrip />
        <TownFactsLine />
        <UsageLine />
      </div>

      <section className="relative h-[60vh] min-h-[320px] overflow-hidden md:h-auto md:min-h-0 live-panel">
        <TownMap
          dots={dots}
          centre={state?.centre ?? null}
          focusId={state?.focus?.door.id ?? null}
          fitKey={showBuilt ? `built:${built.town}:${built.dots.length}` : `town:${state?.town ?? ""}:${dots.length > 0}`}
          onPick={pick}
        />
        <Legend bookable={funnel?.bookable} />
        {canBuild && <BuildTown built={built} setBuilt={setBuilt} />}
        <ComparePanel
          focusId={state?.focus?.door.id ?? null}
          hint={state?.focus ? `${state.focus.door.name} ${state.focus.door.offers.map((o) => o.name).join(" ")}` : ""}
        />
        <CheckDateBox key={state?.focus?.door.id ?? "none"} focusId={state?.focus?.door.id ?? null} focusName={state?.focus?.door.name} />
        <FormBrowser key={state?.form?.bookingId ?? "none"} form={state?.form} now={clock + skew} />
      </section>

      <LogPanel log={state?.log ?? []} />

      <DoorCard focus={state?.focus ?? null} />
      <WalletPanel focus={state?.focus ?? null} now={clock + skew} />
    </div>
  );
}

const SHOW_PROOF_MS = 90_000;
const BIG_PROOF_MS = 15_000;

// The form channel on stage: the boat machine's desktop while the browser types, then the proof.
function FormBrowser({ form, now }: { form?: FormFillView; now: number }) {
  const [closed, setClosed] = useState(false);
  // The live address carries a one-time token: keep the first one so the frame does not reload.
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  if (form?.liveUrl && !liveUrl) setLiveUrl(form.liveUrl);
  if (!form || closed) return null;
  const working = form.status === "starting" || form.status === "running";
  const finishedAt = Date.parse(form.startedAt) + (form.seconds ?? 0) * 1000;
  if (!working && now - finishedAt > SHOW_PROOF_MS) return null;
  // A fill that never reported back (the function died) must not sit on the screen for ever.
  if (working && now - Date.parse(form.startedAt) > 120_000) return null;
  // Full screen while the browser works and for a moment after, then it moves into the map corner.
  const big = working || now - finishedAt < BIG_PROOF_MS;
  const business = form.doorName.replace(/\s*\([^()]*\)$/, "");
  return (
    <div
      className={`${big ? "fixed inset-x-[5vw] inset-y-[5vh] z-50" : "absolute inset-3 z-20"} flex flex-col overflow-hidden rounded-lg bg-black ring-2 ring-[#a9c1ff]`}
      data-testid="form-browser"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-3 text-xl">
        <span>
          {working ? (
            <>
              <i className="mr-3 inline-block size-3 animate-pulse rounded-full bg-[#a9c1ff]" />A browser is filling the web form of {business}
            </>
          ) : form.status === "done" ? (
            <span className="text-[#bdefd9]">The browser sent the web form of {business} in {form.seconds} seconds</span>
          ) : (
            <span className="text-[#ff8a66]">The browser stopped: {form.reason ?? form.status}. The confirm page is used instead</span>
          )}
        </span>
        <button onClick={() => setClosed(true)} className="rounded px-3 py-1 text-base text-zinc-400 ring-1 ring-zinc-700">
          Close
        </button>
      </div>
      {working ? (
        liveUrl ? (
          <iframe src={liveUrl} title="The browser on a boat cloud machine" className="min-h-0 w-full flex-1 border-0 bg-zinc-900" allow="autoplay; clipboard-read; clipboard-write" />
        ) : (
          <p className="grid flex-1 place-items-center text-2xl text-zinc-400">Starting a cloud machine with a browser…</p>
        )
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 px-5 pb-4">
          {(["before", "after"] as const).map((k) => (
            <figure key={k} className="flex min-h-0 flex-col gap-1">
              <figcaption className="text-base text-zinc-400">{k === "before" ? "Before sending: the form, filled in" : "After sending: what the business received"}</figcaption>
              {form[k] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <div className="relative min-h-0 flex-1 overflow-hidden rounded bg-white">
                  {/* The page sits in the middle third of a 1920 wide screenshot: zoom in on it. */}
                  <img src={form[k]} alt={k} className="absolute left-1/2 top-0 w-[240%] max-w-none -translate-x-1/2" />
                </div>
              ) : (
                <div className="grid flex-1 place-items-center rounded bg-zinc-900 text-zinc-500">No screenshot</div>
              )}
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

function Legend({ bookable }: { bookable?: number }) {
  return (
    <div className="live-panel pointer-events-none absolute left-4 top-4 flex gap-5 px-4 py-2 text-base text-[#dce3eb]">
      <span className="flex items-center gap-2">
        <i className="inline-block size-3 rounded-full bg-[#bdefd9]" /> Takes requests{bookable === undefined ? "" : `: ${bookable}`}
      </span>
      <span className="flex items-center gap-2">
        <i className="inline-block size-3 rounded-full bg-[#a9c1ff]" /> Waiting for the owner
      </span>
      <span className="flex items-center gap-2">
        <i className="inline-block size-3 rounded-full bg-[#7ff0c3] shadow-[0_0_10px_#7ff0c3]" /> Owner said yes
      </span>
    </div>
  );
}

function LogPanel({ log }: { log: LogLine[] }) {
  const color: Record<string, string> = {
    tool_call: "text-[#a9c1ff]",
    booking: "text-[#eef2f6]",
    owner: "text-[#bdefd9]",
    wallet: "text-[#bdefd9]",
    refusal: "text-[#ff8a66]",
    error: "text-[#ff8a66]",
    door: "text-[#dce3eb]",
  };
  return (
    <aside className="row-span-1 flex min-h-0 flex-col live-panel">
      <h2 className="live-label px-6 pb-2 pt-5">What is happening</h2>
      <ol className="min-h-0 flex-1 overflow-hidden px-3">
        {log.length === 0 && <li className="px-3 py-2 text-lg text-zinc-500">Waiting for the first assistant.</li>}
        {log.map((l) => (
          <li
            key={`${l.at}-${l.text}`}
            className={`live-row-new flex gap-3 rounded px-3 py-1.5 text-[clamp(0.95rem,1.1vw,1.25rem)] leading-snug ${color[l.kind] ?? ""}`}
          >
            <time className="shrink-0 tabular-nums text-zinc-500">
              {new Date(l.at).toLocaleTimeString("en-GB", { timeZone: "Europe/Helsinki" })}
            </time>
            <span>
              {l.text}
              {l.count > 1 && <span className="text-zinc-500"> ×{l.count}</span>}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function sourceLabel(url: string) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname);
  } catch {
    return url;
  }
}

const FACT_LABEL: Record<string, string> = { bookingMethod: "booking", offer: "service" };

function DoorCard({ focus }: { focus: LiveState["focus"] }) {
  if (!focus) return <section className="live-panel p-6 text-xl text-zinc-500">No business in focus.</section>;
  const d = focus.door;
  const facts = d.facts.filter((f) => f.about !== "logo" && f.about !== REGISTERED);
  const registered = registeredLine(d.facts);
  const steady = steadyFor(d);
  const reach = focus.reach;
  const bookable = reach ? reach.bookable : d.status === "claimed";
  const demo = d.name.match(/^(.*?)\s*\(([^()]*demo business)\)$/i);
  const statusLine = reach
    ? reach.status
    : d.status === "claimed"
      ? "Takes bookings from assistants"
      : d.status === "paused"
        ? "Claimed. Wallet empty, so requests are refused"
        : d.status === "off"
          ? "Claimed. Switched off by its owner"
          : "Takes requests through FindLand";
  return (
    <section className="flex min-h-0 flex-col gap-6 overflow-hidden live-panel px-6 py-5 md:flex-row md:px-8">
      <div className="flex min-h-0 w-full shrink-0 flex-col gap-2 overflow-hidden md:w-[38%]">
        <div className="flex items-center gap-4">
          {d.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.logo} alt="" className="size-14 rounded-lg bg-white object-contain p-1" />
          ) : (
            <div className="grid size-14 place-items-center rounded-lg bg-zinc-800 text-2xl font-semibold">
              {d.name.charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="live-display truncate text-[clamp(1.3rem,1.8vw,2rem)]">{demo ? demo[1] : d.name}</h2>
            <p className={`text-base ${bookable ? "text-[#bdefd9]" : d.status === "paused" ? "text-[#ff8a66]" : "text-zinc-400"}`}>
              {statusLine}
            </p>
          </div>
        </div>
        {d.offers.length > 0 && (
          <p className="line-clamp-2 text-base text-zinc-200">{d.offers.map((o) => (o.price ? `${o.name} (${o.price})` : o.name)).join(" · ")}</p>
        )}
        {d.hours && <p className="line-clamp-1 text-base text-zinc-300">{d.hours}</p>}
        {d.bookingMethod !== "unknown" && <p className="line-clamp-1 text-base text-zinc-400">Today it takes bookings by {d.bookingMethod}</p>}
        {registered && (
          <p
            className="line-clamp-1 shrink-0 text-base text-zinc-400"
            data-trust="registered"
            title={`${registered.text}. Business ID ${registered.businessId}. Source: Finnish company register (PRH)`}
          >
            {registered.text} ·{" "}
            <a href={registered.url} target="_blank" rel="noreferrer" className="text-[#a9c1ff]">
              {registered.businessId} (PRH)
            </a>
          </p>
        )}
        {steady && (
          <p className="line-clamp-2 text-base text-zinc-400" data-trust="steady">
            {steady.line}{" "}
            {steady.sources.map((x) => (
              <a key={x.href} href={x.href} target="_blank" rel="noreferrer" className="mr-2 text-[#a9c1ff]">
                {x.label}
              </a>
            ))}
          </p>
        )}
        <p className="line-clamp-1 text-base text-[#a9c1ff]" data-testid="reach-line">{reachLine(d)}</p>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-hidden text-base">
        {facts.slice(0, 8).map((f, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-20 shrink-0 text-zinc-500">{FACT_LABEL[f.about] ?? f.about}</span>
            <span className="min-w-0 flex-1 truncate text-zinc-200">{f.value}</span>
            <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="max-w-[40%] shrink-0 truncate text-[#a9c1ff]">
              {sourceLabel(f.sourceUrl)}
            </a>
          </li>
        ))}
        {facts.length > 8 && <li className="text-zinc-500">and {facts.length - 8} more facts, each with its source</li>}
      </ul>
    </section>
  );
}

const STATUS_LINE: Record<Booking["status"], string> = {
  requested: "New request",
  sent_to_owner: "Waiting for the owner",
  confirmed: "Owner confirmed",
  declined: "Owner declined. No charge",
  counter_offer: "Owner offered another time",
  in_window: "Booked. Free to cancel until the window ends",
  charged: "Booked. Booking fee taken",
  cancelled: "Cancelled in time. No charge",
  refused: "Refused",
};

const STEP_INDEX: Partial<Record<Booking["status"], number>> = {
  requested: 0,
  sent_to_owner: 1,
  counter_offer: 1,
  confirmed: 2,
  in_window: 3,
  charged: 4,
};
const SENT_LABEL: Record<string, string> = { call: "Called", form: "Form sent", link: "Sent" };

// "21:00" and "Fri 4 Dec" in Helsinki time. A time without an offset is already local.
function timeOf(when: string): { clock: string; day: string } {
  const local = !/(Z|[+-]\d{2}:?\d{2})$/.test(when);
  const d = new Date(local ? `${when}Z` : when);
  if (Number.isNaN(d.getTime())) return { clock: "", day: when };
  const timeZone = local ? "UTC" : "Europe/Helsinki";
  return {
    clock: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }),
    day: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone }),
  };
}

// The phone call as it happens: the last lines of the transcript the voice agent writes onto the booking.
function Transcript({ text }: { text?: string }) {
  const lines = (text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-2);
  if (lines.length === 0) return null;
  return (
    <div className="flex min-h-0 flex-col gap-1 overflow-hidden" data-testid="call-transcript">
      {lines.map((l, i) => (
        <p key={`${i}-${l}`} className="live-bubble live-row-new" data-who={/^owner:/i.test(l) ? "owner" : "agent"}>
          {l.replace(/^(agent|owner):\s*/i, "")}
        </p>
      ))}
    </div>
  );
}

function WalletPanel({ focus, now }: { focus: LiveState["focus"]; now: number }) {
  if (!focus) return <section className="live-panel" />;
  const { wallet, booking } = focus;
  const freeBookings = focus.reach?.free;
  const free = freeBookings ? freeBookings.left : wallet.credits - wallet.held;
  const ends = booking?.status === "in_window" && booking.windowEndsAt ? Date.parse(booking.windowEndsAt) : null;
  const left = ends ? Math.max(0, ends - now) : 0;
  const total = booking?.updatedAt && ends ? Math.max(1, ends - Date.parse(booking.updatedAt)) : 1;
  const refused = booking?.status === "refused";
  const step = booking ? STEP_INDEX[booking.status] : undefined;
  const steps = ["Asked", SENT_LABEL[booking?.channel ?? "link"] ?? "Sent", "Yes", "Window", "Credit"];
  const calling = booking?.channel === "call" && booking.status === "sent_to_owner";
  const ended = booking ? ["declined", "refused", "cancelled"].includes(booking.status) : false;
  const t = booking ? timeOf(booking.request.when) : null;
  return (
    <section className="live-panel flex min-h-0 flex-col gap-3 px-6 py-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="live-label">Booking now</h2>
        <span className={`text-sm tabular-nums ${free <= 0 ? "text-[#ff8a66]" : "text-[#8a94a6]"}`}>
          {freeBookings ? `${freeBookings.left} of ${freeBookings.of} free bookings left` : `${wallet.credits} credits`}
          {wallet.held ? ` · ${wallet.held} held` : ""}
        </span>
      </div>
      {booking && t ? (
        <>
          <div className="flex items-baseline gap-4">
            <span className="live-text text-[clamp(2.2rem,3.6vw,3.4rem)] font-light leading-none tabular-nums">{t.clock}</span>
            <div className="min-w-0">
              <p className="live-display truncate text-lg">{t.day}</p>
              <p className="truncate text-sm text-[#8a94a6]">
                {booking.request.what} · {booking.request.partySize} · {booking.request.guestName}
              </p>
            </div>
          </div>
          <ol className="live-steps">
            {steps.map((label, i) => (
              <li key={label} className="live-step" data-on={step !== undefined && i <= step} data-now={step === i && i < 4}>
                {label}
              </li>
            ))}
          </ol>
          {calling && (
            <p className="flex items-center gap-3 text-base text-[#bdefd9]">
              <i className="live-ring" /> Calling the owner now
            </p>
          )}
          <Transcript text={booking.transcript} />
          {ends ? (
            <div>
              <div className="flex items-baseline justify-between text-base">
                <span className="text-[#dce3eb]">Cancel window</span>
                <span className="live-text text-2xl tabular-nums">{(left / 1000).toFixed(0)}s</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#1d2330]">
                <div className="h-full bg-[#bdefd9] transition-[width] duration-200" style={{ width: `${(left / total) * 100}%` }} />
              </div>
            </div>
          ) : ended ? (
            <p className="text-base text-[#ff8a66]">
              {STATUS_LINE[booking.status]}
              {refused && booking.refusedReason ? `: ${booking.refusedReason}` : ""}
            </p>
          ) : booking.status === "charged" ? (
            <p className="text-base text-[#bdefd9]">
              {booking.paidBy === "free" ? "Booked. Free booking, no fee taken" : STATUS_LINE.charged}
            </p>
          ) : null}
        </>
      ) : (
        <p className="live-text text-xl text-[#8a94a6]">Waiting for the first request.</p>
      )}
      {free <= 0 && !ends && !refused && (
        <p className="text-base text-[#ff8a66]">
          {freeBookings ? "Free bookings used. The next request is held until the owner claims." : "Wallet empty. The next request is refused."}
        </p>
      )}
    </section>
  );
}

function BuildTown({ built, setBuilt }: { built: Built | null; setBuilt: (b: Built | null) => void }) {
  const [name, setName] = useState("");
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    const town = name.trim();
    if (!town) return;
    const dots: Dot[] = [];
    let current: Built = { town, dots, note: "Searching…", running: true };
    setBuilt(current);
    try {
      const res = await fetch("/api/town/build", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ town }),
        signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok || !res.body) throw new Error(res.status === 404 ? "Town builder is not live yet" : `HTTP ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        buf += dec.decode(value, { stream: !done });
        const lines = buf.split("\n");
        buf = done ? "" : (lines.pop() ?? "");
        for (const line of done ? [...lines, buf] : lines) {
          const dot = parseBuildLine(line, dots.length);
          if (dot) {
            dots.push(dot);
            current = { ...current, dots: [...dots], note: `${dots.length} built. Latest: ${dot.name}` };
            setBuilt(current);
          }
        }
        if (done) break;
      }
      setBuilt({ ...current, running: false, note: `${dots.length} businesses built from their own websites` });
    } catch (err) {
      setBuilt({ ...current, running: false, note: (err as Error).message });
    }
  };
  return (
    <form
      onSubmit={run}
      className="live-panel absolute bottom-4 left-4 flex max-w-[min(32rem,90%)] flex-col gap-2 p-3 text-base"
    >
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Build a town, e.g. Inari"
          className="min-w-0 flex-1 rounded bg-zinc-900 px-3 py-2 text-zinc-100 outline-none ring-1 ring-zinc-700 focus:ring-zinc-400"
        />
        <button disabled={built?.running} className="rounded bg-zinc-100 px-4 py-2 font-medium text-zinc-900 disabled:opacity-50">
          Build
        </button>
        {built && !built.running && (
          <button type="button" onClick={() => setBuilt(null)} className="rounded px-3 py-2 text-zinc-300 ring-1 ring-zinc-700">
            Back
          </button>
        )}
      </div>
      {built && <p className="text-zinc-300">{built.note}</p>}
    </form>
  );
}

function parseBuildLine(line: string, n: number): Dot | null {
  const t = line.replace(/^data:\s*/, "").trim();
  if (!t.startsWith("{")) return null;
  try {
    const raw = JSON.parse(t) as Record<string, unknown>;
    const o = (raw.door && typeof raw.door === "object" ? { ...(raw.door as object), ...raw } : raw) as Record<string, unknown>;
    if (typeof o.lat !== "number" || typeof o.lng !== "number" || typeof o.name !== "string") return null;
    return {
      id: typeof o.id === "string" ? o.id : `built-${n}`,
      name: o.name,
      lat: o.lat,
      lng: o.lng,
      bookable: o.status === "claimed",
      activity: "idle",
    };
  } catch {
    return null;
  }
}
