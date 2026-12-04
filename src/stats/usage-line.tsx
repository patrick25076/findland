"use client";

import { useEffect, useState } from "react";

// One quiet line on /live: today's use of the connector, read again every 15 seconds. Hidden when it cannot be read.
export function UsageLine() {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    const load = () =>
      fetch("/stats/data", { cache: "no-store", signal: AbortSignal.timeout(10_000) })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { ok?: boolean; line?: string } | null) => setLine(j?.ok && j.line ? j.line : null))
        .catch(() => setLine(null));
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, []);
  if (!line) return null;
  return (
    <p className="px-8 pb-2 text-xs text-zinc-500" title="Counts only, no personal data. Source: findland.app/stats">
      {line} Counts only: findland.app/stats
    </p>
  );
}
