// One call to Keenable SELECT (the table tool) over its MCP address. Returns the tool's text answer.
const ADDRESS = "https://select.keenable.ai/mcp";
const TIMEOUT_MS = 6 * 60_000;

type Answer = { result?: { content?: { text?: string }[]; isError?: boolean }; error?: { message: string } };

function parse(body: string, type: string | null): Answer {
  if (type?.includes("text/event-stream")) {
    const data = body
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim());
    for (const d of data.reverse()) {
      try {
        const j = JSON.parse(d);
        if (j.result || j.error) return j;
      } catch {}
    }
    return { error: { message: `no result in stream: ${body.slice(0, 200)}` } };
  }
  return JSON.parse(body);
}

async function rpc(method: string, params: unknown, session?: string, id?: number) {
  const key = process.env.KEENABLE_API_KEY;
  if (!key) throw new Error("KEENABLE_API_KEY is not set");
  const res = await fetch(ADDRESS, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "X-API-Key": key,
      ...(session ? { "mcp-session-id": session } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", ...(id === undefined ? {} : { id }), method, params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`SELECT ${method} HTTP ${res.status}: ${body.slice(0, 300)}`);
  return {
    session: res.headers.get("mcp-session-id") ?? session,
    json: id === undefined ? ({} as Answer) : parse(body, res.headers.get("content-type")),
  };
}

export async function select(query: string, what: string): Promise<string> {
  const started = performance.now();
  const log = (ok: boolean, detail = "") =>
    console.log(`[keenable-select] ${what} ${Math.round(performance.now() - started)}ms ${ok ? "ok" : "error"} ${detail}`);
  try {
    const init = await rpc(
      "initialize",
      { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "findland", version: "1" } },
      undefined,
      1,
    );
    await rpc("notifications/initialized", {}, init.session);
    const { json } = await rpc("tools/call", { name: "select", arguments: { query } }, init.session, 2);
    if (json.error) throw new Error(json.error.message);
    const text = (json.result?.content ?? []).map((c) => c.text ?? "").join("\n");
    if (json.result?.isError) throw new Error(text.slice(0, 500));
    log(true, `${text.length} chars`);
    return text;
  } catch (e) {
    log(false, (e as Error).message.slice(0, 200));
    throw e;
  }
}
