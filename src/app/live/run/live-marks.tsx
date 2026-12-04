"use client";

import { useEffect, useState } from "react";

// Proof that the picture is live and not a recording: a clock with seconds in Finnish time that ticks from the
// machine's own clock (the time it last reported, moved on by the seconds since), the age of the picture, and a
// LIVE mark that turns into REPLAY with the date of the recording.
const fin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", day: "numeric", month: "long", year: "numeric" });

export type Marks = {
  /** The machine's own clock (ms) when it last reported. */
  machineNow?: number;
  /** The machine's clock when the newest picture was taken. */
  shotAt?: number;
  /** The viewer's clock when that report arrived. */
  receivedAt: number;
  /** True while the browser is working or waiting for the yes. */
  live: boolean;
  /** When the run started, for the REPLAY date. */
  startedAt?: string;
  replay?: boolean;
};

export function LiveMarks({ marks, big }: { marks: Marks; big?: boolean }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    // The first tick right after mount, so the clock shows at once; then every 100 ms.
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 100);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  const isLive = marks.live && !marks.replay && marks.machineNow !== undefined;
  const sinceReport = now - marks.receivedAt;
  const machineClock = isLive ? (marks.machineNow as number) + sinceReport : now;
  const age = isLive && marks.shotAt ? Math.max(0, ((marks.machineNow as number) - marks.shotAt + sinceReport) / 1000) : null;
  const recorded = marks.startedAt ? new Date(marks.startedAt) : null;
  return (
    <div className={big ? "marks marks-big" : "marks"} aria-live="off">
      <span className={isLive ? "mark mark-live" : "mark mark-replay"}>{isLive ? "LIVE" : `REPLAY${recorded ? ` · recorded ${day.format(recorded)} ${fin.format(recorded)}` : ""}`}</span>
      <span className="marks-clock" title={isLive ? "The clock of the cloud machine, Finnish time" : "Finnish time now"}>
        {now ? fin.format(machineClock) : "--:--:--"}
      </span>
      <span className="marks-note">{isLive ? "Finnish time, from the cloud machine's own clock" : "Finnish time now"}</span>
      {age !== null ? <span className="marks-age">picture {age.toFixed(1)} s old</span> : null}
    </div>
  );
}
