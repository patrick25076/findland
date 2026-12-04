"use client";

import { useEffect, useState } from "react";

// The "travellers say" block on a business card. It asks /api/intel once and shows nothing when we hold no tips.

type Source = { url: string; site: string; date: string | null };
type View = { tip: string; feeling: string; sourceCount: number; age: string; old?: boolean; sources: Source[] };
type Block = { sourceCount: number; newestDate: string | null; praise: View[]; warnings: View[]; tips: View[] };

function Line({ t, mark }: { t: View; mark: string }) {
  return (
    <li className="text-sm text-zinc-700">
      <span className="mr-1 text-zinc-400">{mark}</span>
      {t.tip}{" "}
      <span className="text-xs text-zinc-500">
        {t.old ? `Old: ${t.age}. ` : `${t.age}. `}
        {t.sources.map((s, i) => (
          <a key={s.url} href={s.url} target="_blank" rel="noreferrer nofollow" className="underline decoration-[var(--accent)]">
            {i > 0 ? ", " : ""}
            {s.site}
          </a>
        ))}
      </span>
    </li>
  );
}

export function TravellersSay({ door }: { door: { id: string; name: string } }) {
  const [block, setBlock] = useState<Block | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/intel?doorId=${encodeURIComponent(door.id)}&name=${encodeURIComponent(door.name)}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { travellersSay: Block | null } | null) => setBlock(j?.travellersSay ?? null))
      .catch(() => {});
    return () => stop.abort();
  }, [door.id, door.name]);
  if (!block) return null;
  const { praise, warnings, tips } = block;
  if (praise.length + warnings.length + tips.length === 0) return null;
  return (
    <div className="rounded-xl bg-zinc-50 px-3 py-2" data-testid="travellers-say">
      <p className="text-sm font-medium text-zinc-800">
        Travellers say{" "}
        <span className="font-normal text-zinc-500">
          from {block.sourceCount} public {block.sourceCount === 1 ? "site" : "sites"}, in our words. Opinions, not checked facts.
        </span>
      </p>
      <ul className="mt-1 space-y-1">
        {praise.slice(0, 2).map((t) => (
          <Line key={t.tip} t={t} mark="+" />
        ))}
        {warnings.slice(0, 2).map((t) => (
          <Line key={t.tip} t={t} mark="!" />
        ))}
        {tips.slice(0, 2).map((t) => (
          <Line key={t.tip} t={t} mark="·" />
        ))}
      </ul>
    </div>
  );
}
