// Call the connector the way an assistant does and print the answer with the time it took.
//   pnpm dlx tsx scripts/intel/call.mts https://findland.app local_tips '{"question":"is a husky safari worth it"}'
const [base = "https://findland.app", tool = "local_tips", args = '{"question":"is a husky safari worth it"}'] = process.argv.slice(2);
const t0 = performance.now();
const res = await fetch(`${base}/api/mcp`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "x-findland-internal": "1" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: JSON.parse(args) } }),
  signal: AbortSignal.timeout(30_000),
});
const text = await res.text();
const ms = Math.round(performance.now() - t0);
const line = text.split("\n").find((l) => l.startsWith("data: "))?.slice(6) ?? text;
const out = JSON.parse(line).result?.structuredContent ?? JSON.parse(line);
console.log(`HTTP ${res.status} in ${ms} ms`);
console.log(JSON.stringify(out, null, 1).slice(0, Number(process.env.SHOW ?? 2500)));
