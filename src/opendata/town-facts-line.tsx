"use client";

import { useEffect, useState } from "react";

type Got = { aura: { line: string; numbers: { source: string; licence: string }[] } | null };

// One quiet line on /live: the town in numbers from Aura, with its sources.
export function TownFactsLine() {
  const [got, setGot] = useState<Got | null>(null);
  useEffect(() => {
    fetch("/api/town-facts", { cache: "no-store", signal: AbortSignal.timeout(15_000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Got | null) => setGot(j))
      .catch(() => setGot(null));
  }, []);
  if (!got?.aura) return null;
  const sources = [...new Set(got.aura.numbers.map((n) => `${n.source} (${n.licence})`))].join(", ");
  return (
    <p className="px-8 pb-2 text-xs text-zinc-500" title={`Via Aura MCP. Sources: ${sources}`}>
      {got.aura.line} Open data via Aura: {sources}.
    </p>
  );
}
