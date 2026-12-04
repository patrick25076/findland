"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LiveMarks } from "@/app/live/run/live-marks";
import "@/app/live/run/run.css";

type Step = { atSecond: number; text: string; screenshotUrl?: string };
type Run = {
  runId: string;
  status: "working" | "needs_your_yes" | "confirming" | "booked" | "handed_over" | "failed" | "cancelled" | "expired";
  business: string;
  demoBusiness?: boolean;
  tour: string;
  date: string;
  time?: string;
  people: number;
  site: string;
  startedAt?: string;
  words?: string;
  note?: string;
  machineNow?: number;
  shotAt?: number;
  reason?: string;
  steps: Step[];
  needsYourYes?: {
    whatHappensOnYes: string;
    totalOnPage: string | null;
    ourSum?: string;
    pricesOnPage: { text: string };
    payNow: { text: string };
    cancellation: { freeCancellationOrPayLaterFound: boolean; terms: string[]; against: { terms: string[] }; warning?: string };
    secondsLeft: number;
  };
  confirmation?: { confirmationNumber: string | null; text: string; howToCancel: { cancelUrl: string | null; terms: string[]; how: string } };
  credit?: { charged: boolean; creditsLeft: number | null; note: string };
};
type State = { run: Run; liveUrl: string | null; credits?: number | null };

const LABEL: Record<Run["status"], string> = {
  working: "The browser is working",
  needs_your_yes: "Waiting for your yes",
  confirming: "Sending",
  booked: "Booked",
  handed_over: "Over to you",
  failed: "Stopped",
  cancelled: "Cancelled",
  expired: "Timed out",
};
const LIVE = ["working", "needs_your_yes", "confirming", "handed_over"];

// The address does not change while the screen is open, so there is nothing to subscribe to.
const noSubscribe = () => () => {};
const readSearch = () => window.location.search;

const niceDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export function RunScreen() {
  // null on the server render: the address is read in the browser.
  const search = useSyncExternalStore(noSubscribe, readSearch, () => null);
  const query = search === null ? null : new URLSearchParams(search);
  const id = query ? (query.get("id") ?? "") : null;
  // /live/run?id=last plays the last good run again by itself: the stage fallback when a live run fails.
  const autoplay = query ? query.get("id") === "last" || query.get("replay") === "1" : false;
  const [state, setState] = useState<State | null>(null);
  const [missing, setMissing] = useState(false);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [receivedAt, setReceivedAt] = useState(0);
  const [share, setShare] = useState<{ sharing: boolean; url: string | null; endsAt: number | null } | null | undefined>(undefined);
  const [sharing, setSharing] = useState(false);
  const [replay, setReplay] = useState<number | null>(null);
  const [credits, setCredits] = useState<number | null | undefined>(undefined);
  const askedLive = useRef(false);
  const askedCredits = useRef(false);
  const logBox = useRef<HTMLOListElement | null>(null);

  useEffect(() => {
    if (!id) return;
    let stop = false;
    const load = async () => {
      const wantLive = !askedLive.current;
      const wantCredits = !askedCredits.current;
      try {
        const res = await fetch(`/api/act/state?id=${encodeURIComponent(id)}${wantLive ? "&live=1" : ""}${wantCredits ? "&credits=1" : ""}`, { cache: "no-store" });
        if (res.status === 404) return setMissing(true);
        const next = (await res.json()) as State;
        if (stop) return;
        // The machine may not be up at the first look, so the live browser is asked for until it is there.
        if (wantLive && (next.liveUrl || !LIVE.includes(next.run.status))) {
          askedLive.current = true;
          setLiveUrl(next.liveUrl);
        }
        if (wantCredits) {
          askedCredits.current = true;
          setCredits(next.credits);
        }
        setState(next);
        setReceivedAt(Date.now());
        setTick((n) => n + 1);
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
  }, [id]);

  // Only the team can start a share. Anyone else simply gets no button.
  useEffect(() => {
    void fetch("/api/act/share", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setShare(j))
      .catch(() => setShare(null));
  }, []);
  const doShare = async (action: "start" | "stop") => {
    setSharing(true);
    try {
      const r = await fetch("/api/act/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      if (r.ok) setShare(await r.json());
    } finally {
      setSharing(false);
    }
  };

  const steps = state?.run.steps.length ?? 0;
  useEffect(() => {
    if (logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight;
  }, [steps]);

  const run = state?.run;
  const live = run ? LIVE.includes(run.status) : false;
  // A finished run shows its steps one after the other, so a run can be shown again on stage.
  const shots = run ? run.steps.filter((s) => s.screenshotUrl) : [];
  useEffect(() => {
    if (replay === null || !shots.length) return;
    // The whole run plays in about 20 seconds, whatever the number of pictures.
    const each = Math.max(700, Math.min(2500, Math.round(20000 / shots.length)));
    const timer = setTimeout(() => setReplay(replay + 1 < shots.length ? replay + 1 : autoplay ? 0 : null), replay + 1 < shots.length ? each : 3500);
    return () => clearTimeout(timer);
  }, [replay, shots.length]);

  // A finished run on autoplay starts its replay once the pictures are there.
  const finished = run ? !LIVE.includes(run.status) : false;
  if (autoplay && finished && replay === null && shots.length > 1) setReplay(0);

  // An address without an id has no run to show.
  if (missing || id === "") {
    return (
      <main className="run">
        <p className="run-kicker">FindLand books for you</p>
        <h1>No such run</h1>
        <p className="run-soft">Runs are kept for 3 days. The address needs ?id= with the run id from the chat.</p>
      </main>
    );
  }
  if (!run) {
    return (
      <main className="run">
        <p className="run-kicker">FindLand books for you</p>
        <h1>Starting the browser</h1>
      </main>
    );
  }

  const y = run.needsYourYes;
  const c = run.confirmation;
  const left = credits ?? run.credit?.creditsLeft;
  const still =
    replay !== null && shots[replay]
      ? shots[replay].screenshotUrl!
      : run.status === "booked"
        ? `/api/act/shot?id=${run.runId}&name=confirmation`
        : `/api/act/shot?id=${run.runId}&name=latest&t=${live ? tick : 0}`;

  return (
    <main className="run">
      <header className="run-head">
        <div>
          <p className="run-kicker">FindLand books for you{run.demoBusiness ? " · demo business of the FindLand team" : ""}</p>
          <h1>{run.business}</h1>
          <p className="run-what">
            {run.tour} · {niceDate(run.date)}
            {run.time ? ` at ${run.time}` : ""} · {run.people} {run.people === 1 ? "person" : "people"}
          </p>
        </div>
        <p className="run-status" data-status={run.status}>
          {LABEL[run.status]}
        </p>
      </header>

      <LiveMarks marks={{ machineNow: run.machineNow, shotAt: run.shotAt, receivedAt, live, startedAt: run.startedAt, replay: replay !== null }} big />
      {run.words ? (
        <p className="run-asked">
          <span>Asked in the chat:</span> {run.words}
        </p>
      ) : null}
      {run.note ? <p className="run-asked">{run.note}</p> : null}
      {share ? (
        <p className="run-soft">
          {share.sharing && share.url ? (
            <>
              <input readOnly value={share.url} aria-label="Share address" className="run-share-url" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="run-replay" disabled={sharing} onClick={() => void doShare("stop")}>
                Stop sharing
              </button>
            </>
          ) : (
            <button type="button" className="run-replay" disabled={sharing} onClick={() => void doShare("start")}>
              Share this view for 10 minutes
            </button>
          )}
        </p>
      ) : null}

      <div className="run-body">
        <section className="run-view">
          <div className="run-frame">
            {live && replay === null ? (
              // The moving picture: a new frame several times a second, each one already checked on the machine.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={Math.floor(tick / 270)} src={`/api/act/stream?id=${run.runId}`} alt="What the cloud browser shows, live" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={still} alt="What the cloud browser shows" />
            )}
          </div>
          {replay !== null && shots[replay] ? (
            <p className="run-caption">
              Recording, step {replay + 1} of {shots.length} · <strong>{shots[replay].atSecond.toFixed(1)} s</strong> into the run · {shots[replay].text}
            </p>
          ) : null}
          <p className="run-soft">
            {live
              ? `LIVE: a real Chrome on a cloud machine, on ${run.site}. A new picture several times a second. The card and the contact details are hidden on purpose.`
              : `The run is over and the browser is closed. This is a picture it took on ${run.site}.`}
            {!live && shots.length > 1 ? (
              <button type="button" className="run-replay" onClick={() => setReplay(0)}>
                {replay === null ? "Play the run again" : `Step ${replay + 1} of ${shots.length}`}
              </button>
            ) : null}
          </p>
        </section>

        <aside className="run-side">
          {y ? (
            <section className="run-card run-yes">
              <h2>Nothing is sent yet</h2>
              <p>{y.whatHappensOnYes}</p>
              <dl>
                <dt>Total</dt>
                <dd>{y.totalOnPage ?? y.ourSum ?? "The page shows no total"}</dd>
                <dt>Paid now</dt>
                <dd>{y.payNow.text}</dd>
                <dt>Cancellation, quoted from the page</dt>
                <dd>
                  {y.cancellation.terms.length ? y.cancellation.terms.map((q) => <q key={q}>{q}</q>) : null}
                  {y.cancellation.against.terms.map((q) => (
                    <q key={q} className="run-warn">
                      {q}
                    </q>
                  ))}
                  {!y.cancellation.freeCancellationOrPayLaterFound ? <span className="run-warn">The page shows no free cancellation or pay later wording.</span> : null}
                </dd>
              </dl>
              <p className="run-ask">
                Say yes in the chat to book. <span>{Math.floor(y.secondsLeft / 60)}:{String(y.secondsLeft % 60).padStart(2, "0")} left</span>
              </p>
            </section>
          ) : null}

          {c ? (
            <section className="run-card run-done">
              <h2>{c.confirmationNumber ? `Confirmation ${c.confirmationNumber}` : "Sent and confirmed by the page"}</h2>
              <p className="run-pre">{c.text.slice(0, 420)}</p>
              <p>
                <strong>To cancel:</strong> {c.howToCancel.terms[0] ? <q>{c.howToCancel.terms[0]}</q> : null} {c.howToCancel.how}
              </p>
            </section>
          ) : null}

          {run.reason ? (
            <section className="run-card run-stop">
              <h2>{LABEL[run.status]}</h2>
              <p>{run.reason}</p>
            </section>
          ) : null}

          <section className="run-card">
            <h2>What the browser did</h2>
            <ol className="run-log" ref={logBox}>
              {run.steps.length === 0 ? <li className="run-soft">Starting a cloud machine and its browser</li> : null}
              {run.steps.map((s, i) => (
                <li key={i}>
                  <span>{s.atSecond.toFixed(1)} s</span>
                  {s.text}
                </li>
              ))}
            </ol>
          </section>

          <section className="run-card run-credit">
            <h2>Prepaid credits</h2>
            <p>
              <strong>{left ?? "–"}</strong> left in the team&apos;s CREEM wallet (test mode). One confirmed booking costs 1 credit. Stopping before the yes costs nothing.
            </p>
            {run.credit ? <p className="run-soft">{run.credit.note}</p> : null}
          </section>
        </aside>
      </div>
    </main>
  );
}
