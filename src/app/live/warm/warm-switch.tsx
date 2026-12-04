"use client";

import { useCallback, useEffect, useState } from "react";
import "@/app/live/run/run.css";

type State = { on: boolean; until: string | null; ready: boolean };
type Action = "on" | "off" | "ensure" | "read";

export function WarmSwitch() {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  // The request alone: the state is set in the answer's callback, never before the request goes out.
  const send = useCallback(
    (action: Action) =>
      fetch("/api/act/warm", action === "read" ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) })
        .then(async (res) => {
          if (res.status === 401) return setNote("Open /stage and enter the stage key first.");
          setState((await res.json()) as State);
          setNote("");
        })
        .catch(() => setNote("No answer. Try again."))
        .finally(() => setBusy(false)),
    [],
  );

  const call = useCallback(
    (action: Action) => {
      setBusy(action !== "read" && action !== "ensure");
      return send(action);
    },
    [send],
  );

  // The first read. busy starts false, so it is not set here.
  useEffect(() => {
    void send("read");
  }, [send]);

  // While this page is open and the switch is on, a machine that went away is replaced.
  useEffect(() => {
    if (!state?.on) return;
    const timer = setInterval(() => void call("ensure"), 45_000);
    return () => clearInterval(timer);
  }, [state?.on, call]);

  const until = state?.until ? new Date(state.until).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki" }) : null;

  return (
    <main className="run">
      <p className="run-kicker">FindLand books for you · team only</p>
      <h1>Keep a browser ready</h1>
      <p className="run-what">
        {state === null ? "Reading…" : state.on ? (state.ready ? `A browser machine is ready. A run starts in a few seconds. Stays on until ${until} Finnish time.` : "Getting a browser machine ready…") : "Off. A run takes about 5 seconds longer to start."}
      </p>
      <p className="run-soft">While it is on, one cloud machine waits with the browser driver installed. It holds no guest detail and sends nothing. It turns itself off after 30 minutes. Press On again to give 30 more.</p>
      <p>
        <button type="button" className="run-replay" disabled={busy} onClick={() => void call(state?.on ? "off" : "on")} style={{ minHeight: 56, padding: "12px 28px", fontSize: 20 }}>
          {busy ? "One moment…" : state?.on ? "Switch off" : "Switch on for 30 minutes"}
        </button>
        {state?.on ? (
          <button type="button" className="run-replay" disabled={busy} onClick={() => void call("on")} style={{ minHeight: 56, padding: "12px 28px", fontSize: 20 }}>
            Give 30 more minutes
          </button>
        ) : null}
      </p>
      {note ? <p className="run-warn">{note}</p> : null}
    </main>
  );
}
