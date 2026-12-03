"use client";

import { useEffect, useState } from "react";
import type { Tonight } from "@/tonight/shape";

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit" });

type Tone = "dark" | "light";

const TONE = {
  dark: { box: "bg-[#0b0d10] text-zinc-100", dim: "text-zinc-400", src: "text-zinc-500", link: "text-sky-400", good: "text-green-400", chip: "bg-zinc-800 text-zinc-200", on: "bg-green-500/20 text-green-300" },
  light: { box: "rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-sm", dim: "text-zinc-600", src: "text-zinc-500", link: "text-blue-700", good: "text-emerald-700", chip: "bg-zinc-100 text-zinc-700", on: "bg-emerald-100 text-emerald-800" },
};

function Source({ s, tone }: { s: { source: string; sourceUrl: string; fetchedAt: string; sample?: boolean }; tone: Tone }) {
  const t = TONE[tone];
  return (
    <span className={`block text-xs ${t.src}`}>
      {s.sample && <b className="mr-1 rounded bg-amber-300 px-1 text-black">sample</b>}
      Source:{" "}
      <a href={s.sourceUrl} target="_blank" rel="noreferrer" className={`underline ${t.link}`}>
        {s.source}
      </a>
      , fetched {hhmm(s.fetchedAt)}
    </span>
  );
}

export function TonightStrip({ tone = "dark" }: { tone?: Tone }) {
  const [data, setData] = useState<Tonight | null>(null);

  useEffect(() => {
    let stop = false;
    const off = new URLSearchParams(window.location.search).get("off");
    const load = async () => {
      try {
        const res = await fetch(`/api/tonight${off ? `?off=${encodeURIComponent(off)}` : ""}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(25_000),
        });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as Tonight;
        if (!stop) setData(next);
      } catch {
        // Keep what is on screen: every line already shows the time it was fetched.
      }
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);

  const t = TONE[tone];
  if (!data) return null;
  const { trains, sky, kp, rindex, aurora, suggestion, tours } = data;
  if (!trains && !sky && !kp && !rindex) return null;

  return (
    <section data-tonight className={`flex flex-col gap-2 px-6 py-3 text-sm ${t.box}`}>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-2">
        <h2 className="w-full text-xs font-semibold uppercase tracking-widest lg:w-auto lg:pt-0.5">
          <span className={t.dim}>Tonight in {data.town}</span>
        </h2>

        {trains && (
          <div data-tonight-block="trains">
            <p>
              <span className={t.dim}>Trains from Helsinki </span>
              {trains.arrivals.length === 0 && "no more arrivals listed"}
              {trains.arrivals.map((a, i) => (
                <span key={a.train + a.scheduled}>
                  {i > 0 && " · "}
                  <b>{a.train}</b> {hhmm(a.scheduled)}
                  {a.estimate ? (
                    <span className={a.lateMinutes && a.lateMinutes > 2 ? "text-amber-500" : t.good}> est. {hhmm(a.estimate)}</span>
                  ) : (
                    <span className={t.dim}> scheduled</span>
                  )}
                </span>
              ))}
            </p>
            <Source s={trains} tone={tone} />
          </div>
        )}

        {sky && (
          <div data-tonight-block="sky">
            <p>
              <span className={t.dim}>Sky </span>
              <b>
                {sky.cloudMin === sky.cloudMax ? `${sky.cloudMin} %` : `${sky.cloudMin} to ${sky.cloudMax} %`} cloud
              </b>
              {sky.clearFrom && sky.cloudMax > 25 && `, clear from ${hhmm(sky.clearFrom)}`}
              {typeof sky.tempMin === "number" && typeof sky.tempMax === "number" && (
                <>
                  , <b>{sky.tempMin === sky.tempMax ? `${sky.tempMin} °C` : `${sky.tempMin} to ${sky.tempMax} °C`}</b>
                </>
              )}
              <span className={t.dim}>
                {" "}
                ({hhmm(data.window.from)} to {hhmm(data.window.to)})
              </span>
            </p>
            <Source s={sky} tone={tone} />
          </div>
        )}

        {kp && (
          <div data-tonight-block="kp">
            <p>
              <span className={t.dim}>Aurora forecast </span>
              <b>Kp up to {kp.max.toFixed(1)}</b> around {hhmm(kp.maxAt)}
              {kp.scale && `, storm level ${kp.scale}`}
            </p>
            <Source s={kp} tone={tone} />
          </div>
        )}

        {rindex && (
          <div data-tonight-block="rindex">
            <p>
              <span className={t.dim}>Right now at {rindex.station} ({rindex.km} km) </span>
              <b>R-index {rindex.r}</b>, northern lights {rindex.verdict}
              <span className={t.dim}> (measured {hhmm(rindex.measuredAt)})</span>
            </p>
            <Source s={rindex} tone={tone} />
          </div>
        )}
      </div>

      {(aurora || suggestion || tours) && (
        <div className="flex flex-col gap-1 text-base">
          {aurora && (
            <p data-tonight-line="aurora" className={`font-semibold ${aurora.good ? t.good : ""}`}>
              {aurora.line}
            </p>
          )}
          {suggestion && (
            <p data-tonight-line="suggestion">
              {suggestion.line}{" "}
              {suggestion.bookable.slice(0, 4).map((d) => (
                <span key={d.id} className={`mr-1 rounded px-1.5 py-0.5 text-sm ${t.on}`}>
                  {d.name}
                </span>
              ))}
            </p>
          )}
          {tours && (
            <p data-tonight-line="tours">
              {tours.line}{" "}
              {tours.doors.slice(0, 6).map((d) => (
                <a
                  key={d.id}
                  href={d.website}
                  target="_blank"
                  rel="noreferrer"
                  title={d.bookable ? "Can be booked through assistants" : "Found, no way to reach it yet"}
                  className={`mr-1 inline-block rounded px-1.5 py-0.5 text-sm ${d.bookable ? t.on : t.chip}`}
                >
                  {d.name}
                  {d.bookable ? " · bookable" : ""}
                </a>
              ))}
              {tours.doors.length > 6 && <span className={t.dim}>and {tours.doors.length - 6} more</span>}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
