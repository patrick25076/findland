// Asks find_businesses on a running site the five check queries and prints the top answers in one line each.
//   pnpm dlx tsx scripts/keenable/find-check.mts [https://findland.app]
// The calls carry x-findland-internal: 1, so they stay out of the usage numbers.
const base = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "https://findland.app";
const ROUND1: Record<string, unknown>[] = [
  { query: "restaurant with reindeer near the centre", town: "Rovaniemi" },
  { query: "free outdoor activity", town: "Rovaniemi" },
  { query: "indoor activity for small children", town: "Rovaniemi" },
  { query: "husky safari with hotel pickup for a 4 year old", town: "Rovaniemi" },
  { query: "northern lights tour under 100 euros", town: "Rovaniemi" },
];
// Round 2: questions only a tag on the single tour can answer.
const ROUND2: Record<string, unknown>[] = [
  { query: "husky safari under 100 euros", town: "Rovaniemi" },
  { query: "northern lights tour for a 3 year old", town: "Rovaniemi" },
  { query: "snowmobile safari with hotel pickup under 150 euros", town: "Rovaniemi" },
  { query: "reindeer sleigh ride shorter than 2 hours", town: "Rovaniemi" },
  { query: "ice fishing for a group of 10", town: "Rovaniemi" },
];
const QUERIES = process.argv.includes("--round1") ? ROUND1 : ROUND2;

type Biz = { matchingOffer?: { title: string; priceAdultEur?: number; durationHours?: number; minimumAge?: number; hotelPickup?: string; groupSizeMax?: number }; name: string; offers?: { name: string; price?: string }[]; matchesFilters?: string; tags?: Record<string, { value: unknown }> };

for (const args of QUERIES) {
  const t0 = performance.now();
  const res = await fetch(`${base}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-findland-internal": "1" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "find_businesses", arguments: args } }),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  const line = text.split(/\r?\n/).find((l) => l.startsWith("data:"))?.slice(5) ?? text;
  let out: { count?: number; businesses?: Biz[]; filtersApplied?: unknown; filterNote?: string; freePublicPlaces?: { places: { name: string; type: string }[] }; error?: string };
  try {
    const rpc = JSON.parse(line) as { result?: { structuredContent?: unknown; content?: { text?: string }[] } };
    out = (rpc.result?.structuredContent ?? JSON.parse(rpc.result?.content?.[0]?.text ?? "{}")) as typeof out;
  } catch {
    out = { error: text.slice(0, 200) };
  }
  console.log(`\n"${args.query}"  ${Math.round(performance.now() - t0)} ms  count ${out.count ?? "-"}${out.error ? `  ERROR ${out.error}` : ""}`);
  if (out.filtersApplied) console.log(`  filters: ${JSON.stringify(out.filtersApplied)}`);
  for (const b of out.businesses ?? []) {
    const t = b.tags ?? {};
    const tags = ["activity", "priceBand", "smallChildren", "minimumAge", "setting", "hotelPickup"].filter((k) => t[k]).map((k) => `${k}=${JSON.stringify(t[k].value)}`).join(" ");
    const price = b.offers?.find((o) => o.price)?.price ?? "";
    if (b.matchingOffer) console.log(`      offer: ${JSON.stringify(b.matchingOffer).slice(0, 230)}`);
    console.log(`  - ${b.name}${price ? ` (${price.slice(0, 20)})` : ""}${b.matchesFilters ? ` [${b.matchesFilters}]` : ""}${tags ? `  ${tags}` : ""}`);
  }
  if (out.freePublicPlaces) console.log(`  free public places: ${out.freePublicPlaces.places.map((p) => `${p.name} (${p.type})`).join("; ")}`);
  if (out.filterNote) console.log(`  note: ${out.filterNote.slice(0, 260)}`);
}
process.exit(0);
