// Run: pnpm dlx tsx scripts/recommend/callers.ts [callers] [query]
// 1,000 simulated callers ask find_businesses "best husky safari" with no traveller, each from its own address,
// through the same caller code the route uses. Prints who comes first, how often, and the quality of the first pick.
import { findBusinesses } from "@/app/api/mcp/tools";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";
import { withRotationCaller } from "@/recommend/caller";

type Found = { closeCall?: string; businesses: { doorId: string; name: string; evidenceScore?: number }[] };

export async function firstPicks(n: number, query: string, headersOf: (i: number) => Record<string, string>) {
  const off = { getCached: async () => null, setCached: async () => {} };
  // The fake store starts with one fixture farm that is not a real business: the simulation runs on the town file only.
  const store = new FakeStore();
  store.listDoors = async () => [];
  const s = { store, wallet: new FakeWallet(30), doorBuilder: new FakeDoorBuilder(), cache: off } as unknown as Parameters<typeof findBusinesses>[1];
  const ask = withRotationCaller(() => findBusinesses({ query, town: "Rovaniemi" }, s) as Promise<Found>);
  const first = new Map<string, { name: string; times: number; quality: number }>();
  const top5 = new Set<string>();
  let close = 0;
  for (let i = 0; i < n; i++) {
    const out = await ask(new Request("https://findland.app/api/mcp", { headers: headersOf(i) }));
    const b = out.businesses[0];
    const at = first.get(b.doorId) ?? { name: b.name, times: 0, quality: b.evidenceScore ?? 0 };
    at.times++;
    first.set(b.doorId, at);
    out.businesses.forEach((x) => top5.add(x.doorId));
    if (out.closeCall) close++;
  }
  const rows = [...first.values()].sort((a, b) => b.times - a.times);
  const mean = rows.reduce((sum, r) => sum + r.quality * r.times, 0) / n;
  return { rows, mean, best: Math.max(...rows.map((r) => r.quality)), top5: top5.size, close };
}

async function main() {
  const n = Number(process.argv[2] ?? 1000);
  const query = process.argv[3] ?? "best husky safari";
  const log = console.log;
  console.log = () => {};
  const each = await firstPicks(n, query, (i) => ({ "x-forwarded-for": `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`, "user-agent": "sim" }));
  const marked = await firstPicks(n, query, (i) => ({ "x-forwarded-for": "10.9.9.9", "user-agent": "findland-mcp/1.0", "x-findland-caller": `person-${String(i).padStart(6, "0")}` }));
  const unmarked = await firstPicks(n, query, () => ({ "x-forwarded-for": "10.9.9.9", "user-agent": "findland-mcp/1.0" }));
  const turned = await firstPicks(n, query, (i) => ({ "x-forwarded-for": "10.9.9.9", "user-agent": "findland-mcp/1.0", "x-findland-rotate": `session-${String(i).padStart(6, "0")}` }));
  console.log = log;
  for (const [label, r] of [["each caller from its own address", each], ["through the connector WITH the per user mark", marked], ["through the connector with NO mark", unmarked], ["through the connector with the rotation mark only (x-findland-rotate)", turned]] as const) {
    console.log(`\n${n} callers, "${query}", no traveller, ${label}`);
    console.log(`different operators first: ${r.rows.length} | different operators in a top five: ${r.top5} | answers that said the results were close: ${r.close}`);
    console.log(`quality of the first pick: mean ${r.mean.toFixed(3)}, best possible ${r.best.toFixed(3)}, lowest ${Math.min(...r.rows.map((x) => x.quality)).toFixed(3)} (${(((r.best - r.mean) / r.best) * 100).toFixed(2)}% under the best on average)`);
    for (const x of r.rows) console.log(`  ${String(x.times).padStart(5)}  ${((x.times / n) * 100).toFixed(1).padStart(5)}%  quality ${x.quality.toFixed(3)}  ${x.name}`);
  }
}
if (process.argv[1]?.endsWith("callers.ts")) void main();
