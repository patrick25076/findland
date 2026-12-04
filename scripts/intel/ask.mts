// Twenty questions a visitor really asks, answered from the index, with the time each lookup took.
//   pnpm dlx tsx scripts/intel/ask.mts [--full] ["one question of your own"]
// With --live https://findland.app the questions go to the connector on that site, the way an assistant calls it.
const liveAt = process.argv.indexOf("--live");
const LIVE = liveAt > 0 ? process.argv[liveAt + 1] : undefined;
const loadStarted = performance.now();
const { localTips: localCall, intelSize } = await import("../../src/intel/tips");
const loadMs = performance.now() - loadStarted;

async function liveCall(args: object): Promise<Awaited<ReturnType<typeof localCall>>> {
  const res = await fetch(`${LIVE}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "x-findland-internal": "1" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "local_tips", arguments: args } }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  const line = text.split("\n").find((l) => l.startsWith("data: "))?.slice(6) ?? text;
  return JSON.parse(line).result.structuredContent;
}
const localTips = (q: never) => (LIVE ? liveCall(q) : localCall(q));

const QUESTIONS: { question: string; business?: string; topic?: string }[] = [
  { question: "Is a husky safari worth the money and how long is the ride really?" },
  { question: "Can I see the northern lights without paying for a tour?" },
  { question: "How do I get from the airport to the city centre and what does it cost?" },
  { question: "How to reach Santa Claus Village without a car" },
  { question: "Is Santa Claus Village a tourist trap? How long should we spend there?" },
  { question: "What should I wear at minus 20 and can I rent winter clothes?" },
  { question: "Rovaniemi with a 4 year old: what works and what does not?" },
  { question: "How far ahead do I need to book tours for Christmas week?" },
  { question: "Is there enough snow in late November or early December?" },
  { question: "Where can I eat well without spending a fortune?" },
  { question: "Is a glass igloo worth the price?" },
  { question: "Do I need a driving licence for the snowmobile safari and what about damage costs?" },
  { question: "Which reindeer farm do travellers recommend?" },
  { question: "What disappointed people most in Rovaniemi?" },
  { question: "Is the night train from Helsinki a good idea?" },
  { question: "How much money do I need per day in Rovaniemi?" },
  { question: "Are the husky farms ethical, how are the dogs treated?" },
  { question: "What do travellers say?", business: "Bearhill Husky" },
  { question: "Lohnt sich die Polarlichter Tour in Rovaniemi?" },
  { question: "Where is the best surfing beach in Rovaniemi?" },
];

const own = process.argv.slice(2).filter((a) => !a.startsWith("--") && a !== LIVE);
const full = process.argv.includes("--full");
const list: typeof QUESTIONS = own.length ? own.map((question) => ({ question })) : QUESTIONS;
const times: number[] = [];
console.log(LIVE ? `asking ${LIVE}/api/mcp, times include the network\n` : `index: ${JSON.stringify(intelSize())}, loaded and built in ${loadMs.toFixed(0)} ms\n`);
for (const q of list) {
  const t0 = performance.now();
  const a = await localTips(q as never);
  const ms = performance.now() - t0;
  times.push(ms);
  console.log(`Q: ${q.question}${q.business ? ` [business: ${q.business}]` : ""}`);
  console.log(`   ${ms.toFixed(2)} ms${LIVE ? ` (lookup on the server ${a.lookupMs} ms)` : ""}, ${a.count} tips${a.thin ? ", THIN: " + a.thinWhy : ""}, understood as ${JSON.stringify(a.understoodAs)}`);
  for (const t of a.tips.slice(0, full ? 8 : 4)) {
    console.log(`   - [${t.feeling}${t.business ? `, ${t.business}` : ""}] ${t.tip}`);
    console.log(`     ${t.sourceCount} ${t.sourceCount === 1 ? "site" : "sites"}, ${t.age}${t.old ? " (OLD)" : ""}, ${t.sources.map((s) => s.url).join(" , ")}`);
  }
  console.log();
}
times.sort((a, b) => a - b);
console.log(`lookups: ${times.length}, median ${times[Math.floor(times.length / 2)].toFixed(2)} ms, slowest ${times[times.length - 1].toFixed(2)} ms`);
