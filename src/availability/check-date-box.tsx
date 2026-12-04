"use client";

import { useEffect, useState } from "react";
import type { Availability } from "@/contracts/availability";

// "Check a date" for the business in focus, and the screenshot of a browser check while one runs.
// Both use /api/availability, the same route the connector's check_availability uses.

type Offer = { name: string; fromPrice?: number; duration?: string };
type Latest = { checkId: string; businessName?: string; offer?: string; date: string; people: number; status: string; note?: string; startedAt: string; screenshot?: boolean };

const clock = (iso?: string) =>
  iso ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "";
const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

function Result({ r }: { r: Availability }) {
  const colour = r.available === true ? "text-[#bdefd9]" : r.available === false ? "text-[#ffd9a0]" : "text-zinc-300";
  return (
    <div className="flex flex-col gap-2 text-base" data-testid="availability-result">
      <p className={`text-lg ${colour}`}>{r.note}</p>
      {r.times.length > 0 && (
        <p className="flex flex-wrap gap-2">
          {r.times.map((t) => (
            <span key={t.time} className={`rounded px-2 py-0.5 ${t.free ? "bg-[#bdefd9] text-black" : "bg-zinc-800 text-zinc-500 line-through"}`} title={t.note}>
              {t.time}
              {t.free && t.seatsLeft !== undefined ? ` · ${t.seatsLeft} left` : ""}
            </span>
          ))}
        </p>
      )}
      {r.total !== undefined && (
        <p className="text-zinc-100">
          €{r.pricePerPerson} each, €{r.total} for {r.people}
        </p>
      )}
      {r.bookingUrl && (
        <a href={r.bookingUrl} target="_blank" rel="noreferrer" className="w-fit rounded bg-[#a9c1ff] px-3 py-1 font-semibold text-black">
          Book on their site
        </a>
      )}
      {r.sourceUrl && (
        <p className="text-sm text-zinc-400">
          Read {r.readBy === "browser" ? "by a browser" : `from ${r.system ?? "their booking system"}`} at {clock(r.readAt)}
          {r.fromCache ? " (kept 15 minutes)" : ""}.{" "}
          <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="text-[#a9c1ff]">
            Source
          </a>
          . Seats are not held. You pay the business, not Findland.
        </p>
      )}
      {r.screenshotUrl && (
        <div className="relative h-56 shrink-0 overflow-hidden rounded bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.screenshotUrl} alt="Their booking page, as the browser saw it" className="absolute left-1/2 top-0 w-[300%] max-w-none -translate-x-1/2" />
        </div>
      )}
    </div>
  );
}

export function CheckDateBox({ focusId, focusName }: { focusId: string | null; focusName?: string }) {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [people, setPeople] = useState(2);
  const [offer, setOffer] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Availability | null>(null);
  const [latest, setLatest] = useState<Latest | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let live = true;
    if (!focusId) return;
    fetch(`/api/availability?businessId=${encodeURIComponent(focusId)}`, { signal: AbortSignal.timeout(15000) })
      .then((r) => r.json())
      .then((j: { canCheck: boolean; offers: Offer[] }) => {
        if (!live) return;
        setOffers(j.canCheck ? j.offers : null);
        setOffer(j.offers[0]?.name ?? "");
        setDate((d) => d || tomorrow());
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [focusId]);

  // The newest browser check, whatever business is in focus: shown while it runs and for 90 seconds after.
  useEffect(() => {
    const tick = () =>
      fetch("/api/availability/latest", { cache: "no-store", signal: AbortSignal.timeout(4000) })
        .then((r) => r.json())
        .then((j: { latest: Latest | null }) => {
          setLatest(j.latest);
          setNow(Date.now());
        })
        .catch(() => {});
    void tick();
    const id = setInterval(tick, 4000);
    return () => clearInterval(id);
  }, []);

  async function run(useBrowser: boolean) {
    if (!focusId) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: focusId, date, people, offer, useBrowser: useBrowser || undefined }),
        signal: AbortSignal.timeout(20000),
      });
      let r = (await res.json()) as Availability;
      setResult(r);
      for (let i = 0; i < 12 && r.status === "checking" && r.checkId; i++) {
        await new Promise((ok) => setTimeout(ok, 5000));
        const again = await fetch(`/api/availability?checkId=${r.checkId}`, { cache: "no-store" });
        if (!again.ok) break;
        r = (await again.json()) as Availability;
        setResult(r);
      }
    } catch {
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  const age = latest ? now - Date.parse(latest.startedAt) : Infinity;
  const showLatest = latest && now > 0 && hidden !== latest.checkId &&(latest.status === "checking" ? age < 120_000 : age < 150_000);

  return (
    <>
      {showLatest && (
        <div className="absolute inset-y-3 right-4 z-20 flex w-[34rem] max-w-[92%] flex-col gap-2 overflow-hidden rounded-lg bg-black/90 p-4 ring-2 ring-[#a9c1ff]" data-testid="availability-browser">
          <div className="flex items-start justify-between gap-3 text-base">
            <span>
              {latest.status === "checking" ? <i className="mr-2 inline-block size-3 animate-pulse rounded-full bg-[#a9c1ff]" /> : null}
              {latest.status === "checking" ? "A browser is reading" : "A browser read"} the booking page of <b>{latest.businessName}</b>: {latest.date}, {latest.people} people. It only reads and stops before checkout.
            </span>
            <button onClick={() => setHidden(latest.checkId)} className="rounded px-2 text-sm text-zinc-400 ring-1 ring-zinc-700">
              Close
            </button>
          </div>
          {latest.note && <p className="text-base text-[#bdefd9]">{latest.note}</p>}
          {latest.screenshot && (
            <div className="relative min-h-0 flex-1 overflow-hidden rounded bg-white">
              {/* The page sits in the middle of a 1920 wide screenshot: zoom in on it. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/availability/shot?checkId=${latest.checkId}`} alt="Their booking page, as the browser saw it" className="absolute left-1/2 top-0 w-[300%] max-w-none -translate-x-1/2" />
            </div>
          )}
        </div>
      )}
      {offers && !open && !showLatest && (
        <button
          onClick={() => setOpen(true)}
          className="absolute bottom-4 right-4 z-10 rounded-md bg-black/75 px-4 py-2 text-left text-base text-zinc-200 ring-1 ring-zinc-700 hover:ring-zinc-400"
          data-testid="check-a-date"
        >
          <span className="font-semibold text-zinc-50">Check a date</span> at {focusName}
        </button>
      )}
      {offers && open && !showLatest && (
        <div className="absolute bottom-3 right-4 z-20 flex max-h-[calc(100%-1.5rem)] w-[30rem] max-w-[92%] flex-col gap-3 overflow-auto rounded-lg bg-[#0b0d10] p-4 ring-1 ring-zinc-500">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Check a date at {focusName}</h3>
            <button onClick={() => setOpen(false)} className="rounded bg-zinc-800 px-3 py-1 text-sm">
              Close
            </button>
          </div>
          <select value={offer} onChange={(e) => setOffer(e.target.value)} className="rounded bg-zinc-900 px-2 py-1.5 text-base ring-1 ring-zinc-700" aria-label="Tour">
            {offers.map((o) => (
              <option key={o.name} value={o.name}>
                {o.name}
                {o.fromPrice ? ` (from €${o.fromPrice})` : ""}
              </option>
            ))}
          </select>
          <div className="flex gap-2 text-base">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="flex-1 rounded bg-zinc-900 px-2 py-1.5 ring-1 ring-zinc-700" aria-label="Date" />
            <input type="number" min={1} max={30} value={people} onChange={(e) => setPeople(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} className="w-20 rounded bg-zinc-900 px-2 py-1.5 ring-1 ring-zinc-700" aria-label="People" />
          </div>
          <div className="flex gap-2 text-base">
            <button disabled={busy} onClick={() => run(false)} className="rounded bg-zinc-100 px-3 py-1.5 font-semibold text-black disabled:opacity-50">
              {busy ? "Reading their calendar…" : "Check"}
            </button>
            <button disabled={busy} onClick={() => run(true)} className="rounded bg-zinc-800 px-3 py-1.5 disabled:opacity-50">
              Check with a browser
            </button>
          </div>
          {result && <Result r={result} />}
        </div>
      )}
    </>
  );
}
