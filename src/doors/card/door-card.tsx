"use client";

import { useEffect, useRef, useState } from "react";
import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { registeredLine } from "@/register/line";
import { steadyFor } from "@/keenable/time-machine/steady";
import { PriceLines } from "@/prices/price-line";
import { TravellersSay } from "@/intel/travellers-say";
import { reachLine } from "@/owner-channel/router/choose-channel";
import { accentFromImage } from "./accent";
import { removeListing } from "./actions";
import { factsAbout, fallbackAccent, logoSrc, shortSource } from "./door-look";

type Props = {
  door: Door;
  requestHref?: string;
  onRequest?: (door: Door) => void;
  showRemove?: boolean;
};

export function DoorCard({ door, requestHref, onRequest, showRemove = true }: Props) {
  const [accent, setAccent] = useState(() => fallbackAccent(door.name));
  const [logoFailed, setLogoFailed] = useState(false);
  const logo = logoSrc(door);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      const c = accentFromImage(img);
      if (c) setAccent(c);
    }
  }, [logo]);
  const services = factsAbout(door, "offer");
  const area = factsAbout(door, "area")[0];
  const hours = factsAbout(door, "hours")[0];
  const phone = factsAbout(door, "phone")[0];
  const registered = registeredLine(door.facts);
  const steady = steadyFor(door);
  const claimed = door.status === "claimed";
  const removed = door.status === "off";

  return (
    <article
      className="overflow-hidden rounded-2xl bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200"
      style={{ "--accent": accent } as React.CSSProperties}
      data-accent={accent}
    >
      <div className="h-2 bg-[var(--accent)]" />
      <div className="flex flex-col gap-4 p-4">
        <header className="flex items-center gap-3">
          {logo && !logoFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imgRef}
              src={logo}
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-xl bg-white object-contain ring-1 ring-zinc-200"
              onLoad={(e) => {
                const c = accentFromImage(e.currentTarget);
                if (c) setAccent(c);
              }}
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-2xl font-bold text-white">
              {door.name.slice(0, 1)}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-tight">{door.name}</h2>
            <p className="text-sm text-zinc-600">{door.town}</p>
          </div>
        </header>

        {services.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold uppercase text-zinc-500">Services</h3>
            <ul className="mt-1 flex flex-col gap-1">
              {services.map((f, i) => (
                <FactLine key={i} fact={f} />
              ))}
            </ul>
          </section>
        )}
        {area && <Labelled label="Area" fact={area} />}
        {hours && <Labelled label="Hours" fact={hours} />}
        {phone && <Labelled label="Phone" fact={phone} />}
        {registered && (
          <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm text-zinc-600" data-trust="registered">
            <span>
              {registered.text}. Business ID {registered.businessId}
            </span>
            <a
              href={registered.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-zinc-500 underline decoration-[var(--accent)]"
            >
              Finnish company register (PRH)
            </a>
          </p>
        )}
        {steady && (
          <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm text-zinc-600" data-trust="steady">
            <span>{steady.line}</span>
            <span className="flex gap-2">
              {steady.sources.map((x) => (
                <a
                  key={x.href}
                  href={x.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-zinc-500 underline decoration-[var(--accent)]"
                >
                  {x.label}
                </a>
              ))}
            </span>
          </p>
        )}

        <PriceLines door={door} />
        <TravellersSay door={door} />

        <p className="text-sm text-zinc-600" data-testid="reach-line">
          {reachLine(door)}
        </p>

        {removed ? (
          <p className="rounded-xl bg-zinc-100 px-3 py-2 text-center text-zinc-600">Listing removed by the business</p>
        ) : claimed ? (
          onRequest ? (
            <button
              onClick={() => onRequest(door)}
              className="w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-white"
            >
              Request booking
            </button>
          ) : (
            <a
              href={requestHref ?? `/chat?door=${encodeURIComponent(door.id)}`}
              className="block w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-center text-lg font-semibold text-white"
            >
              Request booking
            </a>
          )
        ) : (
          <p className="rounded-xl bg-zinc-100 px-3 py-2 text-center text-zinc-600">
            Information only. The owner has not opened bookings yet.
          </p>
        )}

        {showRemove && !removed && (
          <form action={removeListing} className="text-right">
            <input type="hidden" name="doorId" value={door.id} />
            <button className="text-xs text-zinc-500 underline">This is my business: remove my listing</button>
          </form>
        )}
      </div>
    </article>
  );
}

function Labelled({ label, fact }: { label: string; fact: Fact }) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase text-zinc-500">{label}</h3>
      <ul className="mt-1">
        <FactLine fact={fact} />
      </ul>
    </section>
  );
}

function FactLine({ fact }: { fact: Fact }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-2">
      <span>{fact.value}</span>
      <a
        href={fact.sourceUrl}
        target="_blank"
        rel="noreferrer"
        className="text-xs text-zinc-500 underline decoration-[var(--accent)]"
        title={`Read ${fact.readAt}`}
      >
        {shortSource(fact.sourceUrl)}
      </a>
    </li>
  );
}
