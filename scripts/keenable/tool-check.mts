// One tool call against the app, printed short. Internal header keeps it out of the usage numbers.
//   pnpm dlx tsx scripts/keenable/tool-check.mts https://findland.app compare_offers '{"kind":"husky safari","maxPriceEur":100}'
const [base, name, json] = process.argv.slice(2);
const res = await fetch(`${base}/api/mcp`, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-findland-internal": "1" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: JSON.parse(json) } }),
  signal: AbortSignal.timeout(60_000),
});
const text = await res.text();
const line = text.split(/\r?\n/).find((l) => l.startsWith("data:"))?.slice(5) ?? text;
const out = JSON.parse(JSON.parse(line).result.content[0].text);
const short = (v: unknown) => JSON.stringify(v)?.slice(0, 300);
for (const [k, v] of Object.entries(out)) {
  if (Array.isArray(v)) {
    console.log(`${k}: ${v.length}`);
    for (const row of v.slice(0, 8)) console.log(`  - ${short(row)}`);
  } else console.log(`${k}: ${short(v)}`);
}
