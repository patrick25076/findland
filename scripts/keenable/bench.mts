// Measures what Keenable really lets us do, so KEENABLE_RPS can be raised the minute a new limit is confirmed.
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/keenable/bench.mts            ramp 5,10,15,20,25,30 a second
//   ... bench.mts --rates 10,25,50,100 --seconds 3                                      other steps
//   ... bench.mts --find "ice fishing trip with a guide Rovaniemi"                      one cold live find, timed
//   ... bench.mts --batch                                                               one fetch of 20 pages = one request
// The ramp sends realtime searches straight to the API with no gate of ours and stops at the first step
// that gets a 429. Each search is billed (about $4 per 1,000), a default ramp is about 300 searches.
import { keenableGateStats, keenableRps } from "../../src/keenable/limit";
// The door builder turns our own gate on, so it is loaded only for --find. The ramp must not pass the gate.

const API = "https://api.keenable.ai/v1";
const key = process.env.KEENABLE_API_KEY;
if (!key) {
  console.log("KEENABLE_API_KEY is not set");
  process.exit(1);
}
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : (process.argv[i + 1] ?? "");
};
const has = (name: string) => process.argv.includes(`--${name}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pct = (xs: number[], p: number) => (xs.length ? xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] : 0);

const TOPICS = ["husky safari", "reindeer farm", "snowmobile tour", "ice fishing", "sauna", "northern lights tour", "ski rental", "restaurant"];

type Shot = { status: number; ms: number; retryAfter?: string; limit?: string };

async function oneSearch(i: number): Promise<Shot> {
  const t0 = performance.now();
  try {
    const res = await fetch(`${API}/search`, {
      method: "POST",
      headers: { "content-type": "application/json", "X-API-Key": key! },
      body: JSON.stringify({ query: `${TOPICS[i % TOPICS.length]} Rovaniemi`, mode: "realtime", max_results: 3, snippet_max_length: 180, disable_cards: true }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await res.text();
    const shot: Shot = { status: res.status, ms: Math.round(performance.now() - t0) };
    if (res.status === 429) {
      shot.retryAfter = res.headers.get("retry-after") ?? undefined;
      try {
        const j = JSON.parse(body) as { code?: string; message?: string; error?: string; limit?: { scope?: string; max?: number; window?: string } };
        shot.limit = [j.code, j.message ?? j.error, j.limit ? `${j.limit.max} per ${j.limit.window} per ${j.limit.scope}` : ""].filter(Boolean).join(" | ");
      } catch {
        shot.limit = body.slice(0, 160);
      }
    }
    return shot;
  } catch (e) {
    return { status: 0, ms: Math.round(performance.now() - t0), limit: (e as Error).message };
  }
}

async function ramp() {
  const rates = (arg("rates") ?? "5,10,15,20,25,30").split(",").map(Number).filter((n) => n > 0);
  const seconds = Number(arg("seconds") ?? 3);
  console.log(`Ramp: realtime searches, ${seconds} seconds per step, steps ${rates.join(", ")} a second. KEENABLE_RPS is ${keenableRps()} now.`);
  console.log("asked/s | sent | ok | 429 | other | got/s | p50 ms | p95 ms | what the 429 said");
  let best = 0;
  for (const rate of rates) {
    const shots: Promise<Shot>[] = [];
    const t0 = performance.now();
    for (let i = 0; i < rate * seconds; i++) {
      shots.push(oneSearch(i));
      await sleep(Math.max(0, t0 + ((i + 1) * 1000) / rate - performance.now()));
    }
    const done = await Promise.all(shots);
    const took = (performance.now() - t0) / 1000;
    const ok = done.filter((s) => s.status === 200);
    const limited = done.filter((s) => s.status === 429);
    const other = done.length - ok.length - limited.length;
    const said = limited[0] ? `${limited[0].limit} | Retry-After ${limited[0].retryAfter ?? "none"}` : "";
    console.log(
      `${rate} | ${done.length} | ${ok.length} | ${limited.length} | ${other} | ${(ok.length / took).toFixed(1)} | ` +
        `${pct(ok.map((s) => s.ms), 0.5)} | ${pct(ok.map((s) => s.ms), 0.95)} | ${said}`,
    );
    if (other) console.log(`  other answers: ${[...new Set(done.filter((s) => s.status !== 200 && s.status !== 429).map((s) => `${s.status} ${s.limit ?? ""}`))].join("; ")}`);
    if (limited.length) {
      console.log(
        `First 429 at ${rate} a second. Highest step with no 429: ${best || "none"}. The 429 names the real limit: set KEENABLE_RPS to that ` +
          `number, or lower while other agents share the key.`,
      );
      return;
    }
    best = rate;
    await sleep(1500);
  }
  console.log(`No 429 up to ${best} a second. KEENABLE_RPS can be ${best}; run again with higher --rates to find the top.`);
}

async function batch() {
  const urls = [
    "https://www.visitrovaniemi.fi", "https://santaclausvillage.info", "https://www.arktikum.fi", "https://www.ranua.fi",
    "https://www.pilke.fi", "https://www.korundi.fi", "https://www.ounasvaara.fi", "https://www.santapark.fi",
    "https://www.rovaniemi.fi", "https://www.laplandsafaris.com", "https://www.huskypoint.fi", "https://www.huskypark.fi",
    "https://www.wildaboutlapland.com", "https://www.nordicodyssey.fi", "https://www.safartica.com", "https://www.beyondarctic.com",
    "https://www.arcticlifestyle.fi", "https://www.sumasauna.com", "https://www.lapinkulta.fi", "https://www.santaclausholidayvillage.fi",
  ];
  const t0 = performance.now();
  const res = await fetch(`${API}/fetch`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-API-Key": key! },
    body: JSON.stringify({ urls, content: { max_chars: 500 } }),
    signal: AbortSignal.timeout(60_000),
  });
  const j = (await res.json()) as { results?: { error?: unknown }[] };
  const read = (j.results ?? []).filter((r) => !r.error).length;
  console.log(`Batch: one fetch of ${urls.length} pages, HTTP ${res.status}, ${read} read, ${Math.round(performance.now() - t0)} ms, 1 request against the limit.`);
}

async function find(query: string) {
  const { KeenableDoorBuilder } = await import("../../src/doors/keenable-door-builder");
  const t0 = performance.now();
  const doors = await new KeenableDoorBuilder().find(query, 5);
  const ms = Math.round(performance.now() - t0);
  const s = keenableGateStats();
  console.log(`Cold find "${query}": ${ms} ms, ${doors.length} businesses built, ${s.sent} Keenable requests, ${s.refused} refused (429), ${s.waitedMs} ms spent waiting at our own gate (KEENABLE_RPS ${s.rps}).`);
  for (const d of doors) console.log(`  ${d.name} | ${d.website} | ${d.offers.length} offers | ${d.facts.length} facts`);
}

if (arg("find")) await find(arg("find")!);
else if (has("batch")) await batch();
else await ramp();
process.exit(0);
