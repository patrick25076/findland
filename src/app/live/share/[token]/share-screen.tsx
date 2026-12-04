"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LiveMarks } from "@/app/live/run/live-marks";
import "@/app/live/run/run.css";

type ShareRun = {
  status: string;
  business: string;
  tour: string;
  date: string;
  people: number;
  site: string;
  startedAt?: string;
  words?: string;
  machineNow?: number;
  shotAt?: number;
  reason?: string;
  steps: { atSecond: number; text: string }[];
  total: string | null;
  payNow: string | null;
  secondsLeft: number | null;
};
type ShareState = { endsAt: number; serverNow: number; run: ShareRun | null };

const LABEL: Record<string, string> = {
  working: "The browser is working",
  needs_your_yes: "Stopped before paying: waiting for the yes",
  confirming: "Booking",
  booked: "Booked",
  handed_over: "Over to the owner",
  failed: "Stopped",
  cancelled: "Cancelled",
  expired: "Timed out",
};
const LIVE = ["working", "needs_your_yes", "confirming", "handed_over"];
// The address does not change while the screen is open, so there is nothing to subscribe to.
const noSubscribe = () => () => {};
const tokenInPath = () => window.location.pathname.split("/").filter(Boolean).pop() ?? "";

const niceDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function ShareScreen() {
  // null on the server render: the token is read from the address in the browser.
  const token = useSyncExternalStore(noSubscribe, tokenInPath, () => null);
  const [state, setState] = useState<ShareState | null>(null);
  const [ended, setEnded] = useState(false);
  const [receivedAt, setReceivedAt] = useState(0);
  const [tick, setTick] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const logBox = useRef<HTMLOListElement | null>(null);

  useEffect(() => {
    if (!token) return;
    let stop = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/act/share/${token}/state`, { cache: "no-store" });
        if (res.status === 404) return setEnded(true);
        const next = (await res.json()) as ShareState;
        if (stop) return;
        setState(next);
        setReceivedAt(Date.now());
        setTick((n) => n + 1);
        setLeft(Math.max(0, Math.round((next.endsAt - next.serverNow) / 1000)));
      } catch {
        // The next second tries again.
      }
    };
    void load();
    const timer = setInterval(load, 1000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [token]);

  useEffect(() => {
    const timer = setInterval(() => setLeft((n) => (n === null ? n : Math.max(0, n - 1))), 1000);
    return () => clearInterval(timer);
  }, []);

  const count = state?.run?.steps.length ?? 0;
  useEffect(() => {
    if (logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight;
  }, [count]);

  if (ended || left === 0) {
    return (
      <main className="run share">
        <p className="run-kicker">FindLand books for you</p>
        <h1>This view has ended</h1>
        <p className="run-soft">A share lasts 10 minutes, or until the owner stops it. Ask for a new address.</p>
      </main>
    );
  }
  const run = state?.run;
  if (!run) {
    return (
      <main className="run share">
        <p className="run-kicker">FindLand books for you · live view</p>
        <h1>{state ? "No booking run right now" : "Opening the view…"}</h1>
        <p className="run-soft">When a run starts, this page shows its browser.</p>
      </main>
    );
  }
  const live = LIVE.includes(run.status);
  return (
    <main className="run share">
      <header className="run-head">
        <div>
          <p className="run-kicker">FindLand books for you · live view, read only</p>
          <h1>{run.business}</h1>
          <p className="run-what">
            {run.tour} · {niceDate(run.date)} · {run.people} {run.people === 1 ? "adult" : "adults"}
          </p>
        </div>
        <p className="run-status" data-status={run.status}>
          {LABEL[run.status] ?? run.status}
        </p>
      </header>
      <LiveMarks marks={{ machineNow: run.machineNow, shotAt: run.shotAt, receivedAt, live, startedAt: run.startedAt }} big />
      {run.words ? (
        <p className="run-asked">
          <span>Asked in the chat:</span> {run.words}
        </p>
      ) : null}
      <div className="run-body share-body">
        <section className="run-view">
          <div className="run-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={live ? Math.floor(tick / 270) : "still"}
              src={live ? `/api/act/share/${token}/stream` : `/api/act/share/${token}/shot?t=0`}
              alt="What the cloud browser shows"
            />
          </div>
          <p className="run-soft">A real Chrome on a cloud machine, on {run.site}. Several pictures a second. The card and the contact details are hidden on purpose.</p>
        </section>
        <aside className="run-side">
          {run.status === "needs_your_yes" ? (
            <section className="run-card run-yes">
              <h2>Nothing is booked yet</h2>
              <dl>
                <dt>Total</dt>
                <dd>{run.total ?? "–"}</dd>
                <dt>Paid now</dt>
                <dd>{run.payNow ?? "–"}</dd>
              </dl>
            </section>
          ) : null}
          {run.reason ? (
            <section className="run-card run-stop">
              <h2>{LABEL[run.status] ?? run.status}</h2>
              <p>{run.reason}</p>
            </section>
          ) : null}
          <section className="run-card">
            <h2>What the browser does</h2>
            <ol className="run-log" ref={logBox}>
              {run.steps.length === 0 ? <li className="run-soft">Starting the browser</li> : null}
              {run.steps.map((s, i) => (
                <li key={i}>
                  <span>{s.atSecond.toFixed(1)} s</span>
                  {s.text}
                </li>
              ))}
            </ol>
          </section>
          <p className="run-soft">This address stops working in {left === null ? "…" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}.</p>
        </aside>
      </div>
    </main>
  );
}
