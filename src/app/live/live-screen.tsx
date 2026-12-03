"use client";

import { steadyFor } from "@/keenable/time-machine/steady";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Booking } from "@/contracts/booking";
import type { Dot, FormFillView, LiveState, LogLine } from "@/app/live/live-state";
import { reachLine } from "@/owner-channel/router/choose-channel";
import { TownMap } from "@/app/live/town-map";
import { REGISTERED, registeredLine } from "@/register/line";
import { TonightStrip } from "@/tonight/strip";
import { TownFactsLine } from "@/opendata/town-facts-line";
import { ComparePanel } from "@/compare/compare-panel";
import "@/app/live/live.css";

type Built = { town: string; dots: Dot[]; note: string; running: boolean };

export function LiveScreen() {
  const [state, setState] = useState<LiveState | null>(null);
  const [offline, setOffline] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  const [clock, setClock] = useState(0);
  const skew = useRef(0);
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
        skew.current = Date.parse(s.now) - Date.now();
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
    <div className="fixed inset-0 grid grid-cols-[minmax(0,1fr)_minmax(360px,30vw)] grid-rows-[auto_auto_minmax(0,1fr)_minmax(220px,32vh)] gap-px bg-zinc-800 font-sans text-zinc-100">
      <header className="col-span-2 flex items-baseline justify-between gap-6 bg-[#0b0d10] px-8 py-5">
        {funnel ? (
          <div>
            <h1 className="text-[clamp(1.5rem,2.6vw,3rem)] font-semibold leading-tight tracking-tight">
              <span className="tabular-nums text-green-400">{funnel.bookable}</span> {funnel.bookable === 1 ? "business" : "businesses"} in {townName} can be
              booked through AI assistants.
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              {funnel.words.reach} {funnel.words.email} {funnel.words.found}
            </p>
          </div>
        ) : (
          <h1 className="text-[clamp(1.5rem,2.6vw,3rem)] font-semibold leading-tight tracking-tight">
            <span className="tabular-nums">{dots.length}</span> {dots.length === 1 ? "business" : "businesses"} in {townName} can now be found by AI
            assistants.
          </h1>
        )}
        <span className={`shrink-0 text-sm ${offline ? "text-red-400" : "text-zinc-500"}`}>
          {offline ? "Connection lost, retrying" : "Live"}
        </span>
      </header>

      <div className="col-span-2 bg-[#0b0d10]">
        <TonightStrip />
        <TownFactsLine />
      </div>

      <section className="relative overflow-hidden bg-[#0b0d10]">
        <TownMap
          dots={dots}
          centre={state?.centre ?? null}
          focusId={state?.focus?.door.id ?? null}
          fitKey={showBuilt ? `built:${built.town}:${built.dots.length}` : `town:${state?.town ?? ""}:${dots.length > 0}`}
          onPick={pick}
        />
        <Legend bookable={funnel?.bookable} />
        <BuildTown built={built} setBuilt={setBuilt} />
        <ComparePanel
          focusId={state?.focus?.door.id ?? null}
          hint={state?.focus ? `${state.focus.door.name} ${state.focus.door.offers.map((o) => o.name).join(" ")}` : ""}
        />
        <FormBrowser key={state?.form?.bookingId ?? "none"} form={state?.form} now={clock + skew.current} />
      </section>

      <LogPanel log={state?.log ?? []} />

      <DoorCard focus={state?.focus ?? null} />
      <WalletPanel focus={state?.focus ?? null} now={clock + skew.current} />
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
      className={`${big ? "fixed inset-x-[5vw] inset-y-[5vh] z-50" : "absolute inset-3 z-20"} flex flex-col overflow-hidden rounded-lg bg-black ring-2 ring-sky-400`}
      data-testid="form-browser"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-3 text-xl">
        <span>
          {working ? (
            <>
              <i className="mr-3 inline-block size-3 animate-pulse rounded-full bg-sky-400" />A browser is filling the web form of {business}
            </>
          ) : form.status === "done" ? (
            <span className="text-green-400">The browser sent the web form of {business} in {form.seconds} seconds</span>
          ) : (
            <span className="text-red-400">The browser stopped: {form.reason ?? form.status}. The confirm page is used instead</span>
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
    <div className="pointer-events-none absolute left-4 top-4 flex gap-5 rounded-md bg-black/70 px-4 py-2 text-base text-zinc-300">
      <span className="flex items-center gap-2">
        <i className="inline-block size-3 rounded-full bg-zinc-500" /> Found, no way to reach it yet
      </span>
      <span className="flex items-center gap-2">
        <i className="inline-block size-3 rounded-full bg-green-500" /> Can be booked{bookable === undefined ? "" : `: ${bookable}`}
      </span>
      <span className="flex items-center gap-2">
        <i className="inline-block size-3 rounded-full bg-yellow-300" /> Waiting for the owner
      </span>
    </div>
  );
}

function LogPanel({ log }: { log: LogLine[] }) {
  const color: Record<string, string> = {
    tool_call: "text-sky-300",
    booking: "text-zinc-100",
    owner: "text-yellow-200",
    wallet: "text-green-300",
    refusal: "text-red-400",
    error: "text-red-400",
    door: "text-zinc-300",
  };
  return (
    <aside className="row-span-1 flex min-h-0 flex-col bg-[#0b0d10]">
      <h2 className="px-6 pb-2 pt-4 text-sm uppercase tracking-widest text-zinc-500">What is happening</h2>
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
  if (!focus) return <section className="bg-[#0b0d10] p-6 text-xl text-zinc-500">No business in focus.</section>;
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
          : "Found, not claimed yet";
  return (
    <section className="flex min-h-0 gap-6 overflow-hidden bg-[#0b0d10] px-8 py-5">
      <div className="flex min-h-0 w-[38%] shrink-0 flex-col gap-2 overflow-hidden">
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
            <h2 className="truncate text-[clamp(1.3rem,1.8vw,2rem)] font-semibold">{demo ? demo[1] : d.name}</h2>
            {demo && (
              <p className="w-fit rounded bg-amber-300 px-2 text-sm font-semibold text-black">{demo[2]}</p>
            )}
            <p className={`text-base ${bookable ? "text-green-400" : d.status === "paused" ? "text-red-400" : "text-zinc-400"}`}>
              {statusLine}
            </p>
            {reach?.demo && <p className="text-base text-amber-300">{reach.demo}</p>}
          </div>
        </div>
        {d.offers.length > 0 && (
          <p className="line-clamp-2 text-base text-zinc-200">{d.offers.map((o) => (o.price ? `${o.name} (${o.price})` : o.name)).join(" · ")}</p>
        )}
        {d.hours && <p className="line-clamp-1 text-base text-zinc-300">{d.hours}</p>}
        <p className="line-clamp-1 text-base text-zinc-400">Today it takes bookings by {d.bookingMethod === "unknown" ? "unknown means" : d.bookingMethod}</p>
        {registered && (
          <p
            className="line-clamp-1 shrink-0 text-base text-zinc-400"
            data-trust="registered"
            title={`${registered.text}. Business ID ${registered.businessId}. Source: Finnish company register (PRH)`}
          >
            {registered.text} ·{" "}
            <a href={registered.url} target="_blank" rel="noreferrer" className="text-sky-400">
              {registered.businessId} (PRH)
            </a>
          </p>
        )}
        {steady && (
          <p className="line-clamp-2 text-base text-zinc-400" data-trust="steady">
            {steady.line}{" "}
            {steady.sources.map((x) => (
              <a key={x.href} href={x.href} target="_blank" rel="noreferrer" className="mr-2 text-sky-400">
                {x.label}
              </a>
            ))}
          </p>
        )}
        <p className="line-clamp-1 text-base text-sky-300" data-testid="reach-line">{reachLine(d)}</p>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-hidden text-base">
        {facts.slice(0, 8).map((f, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-20 shrink-0 text-zinc-500">{FACT_LABEL[f.about] ?? f.about}</span>
            <span className="min-w-0 flex-1 truncate text-zinc-200">{f.value}</span>
            <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="max-w-[40%] shrink-0 truncate text-sky-400">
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

function WalletPanel({ focus, now }: { focus: LiveState["focus"]; now: number }) {
  if (!focus) return <section className="bg-[#0b0d10]" />;
  const { wallet, booking } = focus;
  const freeBookings = focus.reach?.free;
  const free = freeBookings ? freeBookings.left : wallet.credits - wallet.held;
  const ends = booking?.status === "in_window" && booking.windowEndsAt ? Date.parse(booking.windowEndsAt) : null;
  const left = ends ? Math.max(0, ends - now) : 0;
  const total = booking?.updatedAt && ends ? Math.max(1, ends - Date.parse(booking.updatedAt)) : 1;
  const refused = booking?.status === "refused";
  return (
    <section className="flex min-h-0 flex-col gap-3 bg-[#0b0d10] px-6 py-5">
      <h2 className="text-sm uppercase tracking-widest text-zinc-500">{freeBookings ? `Free bookings (first ${freeBookings.of}, no fee)` : "Wallet (CREEM credits)"}</h2>
      <div className="flex items-end gap-6">
        <div>
          <div className={`text-[clamp(2.5rem,4.5vw,4rem)] font-semibold leading-none tabular-nums ${free <= 0 ? "text-red-400" : "text-zinc-50"}`}>
            {freeBookings ? freeBookings.left : wallet.credits}
          </div>
          <div className="text-base text-zinc-400">{freeBookings ? `of ${freeBookings.of} left` : "credits"}</div>
        </div>
        <div>
          <div className="text-3xl tabular-nums text-yellow-200">{wallet.held}</div>
          <div className="text-base text-zinc-400">held</div>
        </div>
      </div>
      {ends ? (
        <div>
          <div className="flex items-baseline justify-between text-lg">
            <span>Cancel window</span>
            <span className="text-3xl font-semibold tabular-nums">{(left / 1000).toFixed(0)}s</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded bg-zinc-800">
            <div className="h-full bg-green-400 transition-[width] duration-200" style={{ width: `${(left / total) * 100}%` }} />
          </div>
        </div>
      ) : booking && !(free <= 0 && !refused) ? (
        <p className={`text-xl ${refused ? "text-red-400" : "text-zinc-200"}`}>
          {booking.status === "charged" && booking.paidBy === "free" ? "Booked. Free booking, no fee taken" : STATUS_LINE[booking.status]}
          {refused && booking.refusedReason ? `: ${booking.refusedReason}` : ""}
        </p>
      ) : null}
      {free <= 0 && !ends && !refused && (
        <p className="text-xl text-red-400">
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
      className="absolute bottom-4 left-4 flex max-w-[min(32rem,90%)] flex-col gap-2 rounded-md bg-black/75 p-3 text-base"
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
