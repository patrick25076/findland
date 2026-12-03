"use client";

import { useEffect, useRef, useState } from "react";
import type { CompareAnswer } from "@/compare/answer";
import { COMPARE_KINDS } from "@/compare/kinds";

type Table = Exclude<CompareAnswer, { error: string }>;
type Cell = { value: string; source: string } | undefined;

const euro = (n?: number) => (n === undefined ? "" : `€${Number.isInteger(n) ? n : n.toFixed(2)}`);
const time = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki" }).format(new Date(iso));

function Linked({ cell, clamp = true }: { cell: Cell; clamp?: boolean }) {
  if (!cell) return <span className="text-zinc-600">not on the page</span>;
  return (
    <a href={cell.source} target="_blank" rel="noreferrer" title={cell.source} className={`${clamp ? "line-clamp-2" : ""} underline decoration-zinc-600 underline-offset-2 hover:decoration-zinc-200`}>
      {cell.value}
    </a>
  );
}

// The compare table for the kind of offer the business in focus sells. Collapsed to one line until pressed.
export function ComparePanel({ focusId, hint }: { focusId: string | null; hint: string }) {
  const [table, setTable] = useState<Table | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const shown = useRef(false);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const q = new URLSearchParams();
        if (picked) q.set("kind", picked);
        else {
          if (focusId) q.set("focus", focusId);
          q.set("hint", hint.slice(0, 400));
        }
        const get = async (query: string) => {
          const res = await fetch(`/api/compare?${query}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
          return res.ok ? ((await res.json()) as Table | { kind: null }) : { kind: null };
        };
        let t = await get(q.toString());
        // A business in focus that sells none of the four kinds keeps the last table on screen.
        // With no table yet, start with the kind of the stage booking.
        if (!t.kind && !shown.current) t = await get("kind=northern+lights+tour");
        if (!stop && t.kind) {
          shown.current = true;
          setTable(t as Table);
        }
      } catch {}
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [focusId, hint, picked]);

  if (!table) return null;
  const plural = COMPARE_KINDS.find((k) => k.kind === table.kind)?.plural ?? table.kind;
  const range = table.priceRangeAdultEur;

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute right-4 top-4 z-10 max-w-[21rem] rounded-md bg-black/75 px-4 py-2 text-left text-base text-zinc-200 ring-1 ring-zinc-700 hover:ring-zinc-400"
      >
        <span className="font-semibold text-zinc-50">Compare</span> {table.businesses} {plural} in {table.town}
        {table.medianPriceAdultEur !== undefined ? ` · median ${euro(table.medianPriceAdultEur)} per adult` : ""}
        {range ? ` · ${euro(range.min)} to ${euro(range.max)}` : ""}
      </button>
    );
  }

  return (
    <div className="fixed inset-x-[4vw] inset-y-[5vh] z-40 flex flex-col overflow-hidden rounded-lg bg-[#0b0d10] shadow-2xl ring-1 ring-zinc-500">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-zinc-800 px-5 py-3">
        <h2 className="text-xl font-semibold">
          Compare: {table.businesses} {plural} in {table.town}
        </h2>
        <div className="flex gap-1.5 text-sm">
          {COMPARE_KINDS.map((k) => (
            <button
              key={k.kind}
              onClick={() => setPicked(k.kind)}
              className={`rounded px-2 py-1 ${k.kind === table.kind ? "bg-zinc-100 text-zinc-900" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"}`}
            >
              {k.plural}
            </button>
          ))}
        </div>
        <button onClick={() => setOpen(false)} className="ml-auto rounded bg-zinc-800 px-3 py-1 text-sm hover:bg-zinc-700">
          Close
        </button>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-1 border-b border-zinc-800 px-5 py-3 text-base text-zinc-300">
        {table.medianPriceAdultEur !== undefined && (
          <span>
            Median <b className="text-zinc-50">{euro(table.medianPriceAdultEur)}</b> per adult
          </span>
        )}
        {range && (
          <span>
            Range <b className="text-zinc-50">{euro(range.min)} to {euro(range.max)}</b>
          </span>
        )}
        {table.cheapest && (
          <span>
            Cheapest <b className="text-zinc-50">{table.cheapest.business}</b> {euro(table.cheapest.priceAdultEur)}
          </span>
        )}
        <span>
          <b className="text-green-400">{table.bookableThroughUs.length}</b> can be booked through Findland
        </span>
        <span>{table.withPrice} of {table.businesses} print a price</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 bg-zinc-900 text-zinc-400">
            <tr>
              {["Business", "Offer", "Per adult", "Duration", "Group size", "Included", "How to book"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={`${r.business}|${r.offer}`} className="border-t border-zinc-800 align-top">
                <td className="px-3 py-2 font-medium text-zinc-50">
                  <span
                    title={r.canBook ? "Takes bookings through Findland" : "Information only"}
                    className={`mr-2 inline-block size-2.5 rounded-full ${r.canBook ? "bg-green-400" : "bg-zinc-600"}`}
                  />
                  {r.business}
                </td>
                <td className="max-w-[16rem] px-3 py-2">
                  <Linked cell={{ value: r.offer, source: r.priceSource }} />
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-base font-semibold tabular-nums">
                  {r.priceAdultEur === undefined ? (
                    <span className="text-sm font-normal text-zinc-600">no price printed</span>
                  ) : (
                    <a href={r.priceSource} target="_blank" rel="noreferrer" title={r.priceQuote ?? r.priceSource} className="underline decoration-zinc-600 underline-offset-2">
                      {euro(r.priceAdultEur)}
                    </a>
                  )}
                </td>
                <td className="max-w-[10rem] px-3 py-2"><Linked cell={r.duration} /></td>
                <td className="max-w-[10rem] px-3 py-2"><Linked cell={r.groupSize} /></td>
                <td className="max-w-[18rem] px-3 py-2"><Linked cell={r.included} /></td>
                <td className="max-w-[16rem] px-3 py-2"><Linked cell={r.howToBook} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-zinc-800 px-5 py-2 text-sm text-zinc-400">
        Built at {time(table.builtAt)} by Keenable SELECT in {Math.round(table.buildSeconds)} seconds. Every value links to the page it was
        read from. Extraction does not fact-check its sources.
      </p>
    </div>
  );
}
