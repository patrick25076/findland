// Call one tool of the public connector and print the text of its answer.
// Run: node scripts/lapland/mcp-call.mjs find_businesses '{"query":"husky safari","town":"Levi"}' [max chars]
const [tool, args = "{}", max = "1800"] = process.argv.slice(2);
const URL_ = process.env.MCP_URL ?? "https://mcp.findland.app/mcp";
const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };

async function rpc(body, session) {
  const res = await fetch(URL_, { method: "POST", headers: { ...headers, ...(session ? { "mcp-session-id": session } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
  const text = await res.text();
  const data = text.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
  const json = data.length ? JSON.parse(data[data.length - 1]) : text ? JSON.parse(text) : {};
  return { session: res.headers.get("mcp-session-id") ?? session, json };
}

const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "lap1-check", version: "1" } } });
await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, init.session);
const { json } = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool, arguments: JSON.parse(args) } }, init.session);
const text = (json.result?.content ?? []).map((c) => c.text ?? "").join("\n") || JSON.stringify(json);
console.log(text.slice(0, Number(max)));
