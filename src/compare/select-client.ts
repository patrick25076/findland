// Keenable SELECT: one SQL query over web pages, through its MCP address. Only the build script calls this.
const SELECT_URL = "https://select.keenable.ai/mcp";
const TIMEOUT_MS = 280_000;

type Rpc = {
  id?: number;
  result?: { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean };
  error?: { message: string };
};

async function rpc(
  method: string,
  params: unknown,
  session?: string,
  id?: number,
): Promise<{ body: Rpc | null; session?: string }> {
  const key = process.env.KEENABLE_API_KEY;
  if (!key) throw new Error("KEENABLE_API_KEY is not set");
  const res = await fetch(SELECT_URL, {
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
  if (!res.ok) throw new Error(`select ${method} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const sid = res.headers.get("mcp-session-id") ?? session;
  if (id === undefined) return { body: null, session: sid };
  const text = await res.text();
  let body: Rpc | null = null;
  if ((res.headers.get("content-type") ?? "").includes("text/event-stream")) {
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const msg = JSON.parse(line.slice(5)) as Rpc;
      if (msg.id === id) body = msg;
    }
  } else body = JSON.parse(text) as Rpc;
  return { body, session: sid };
}

let sessionId: Promise<string | undefined> | undefined;
function session() {
  sessionId ??= (async () => {
    const init = await rpc(
      "initialize",
      { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "findland-compare", version: "0.1.0" } },
      undefined,
      1,
    );
    await rpc("notifications/initialized", {}, init.session);
    return init.session;
  })();
  return sessionId;
}

let nextId = 2;

export type SelectAnswer = {
  text: string;
  structured: unknown;
  resultSetId: string | null;
  totalRows: number | null;
  ms: number;
};

export async function select(query: string, what: string): Promise<SelectAnswer> {
  const t0 = Date.now();
  try {
    const sid = await session();
    const { body } = await rpc("tools/call", { name: "select", arguments: { query } }, sid, nextId++);
    if (!body) throw new Error("no answer");
    if (body.error) throw new Error(body.error.message);
    const text = (body.result?.content ?? []).map((c) => c.text ?? "").join("\n");
    if (body.result?.isError) throw new Error(text.slice(0, 500));
    const ms = Date.now() - t0;
    console.log(`[keenable] select ${what} ${ms}ms ok`);
    return {
      text,
      structured: body.result?.structuredContent ?? null,
      resultSetId: text.match(/result_set_id:\s*(\w+)/)?.[1] ?? null,
      totalRows: Number(text.match(/total_rows:\s*(\d+)/)?.[1] ?? NaN) || null,
      ms,
    };
  } catch (e) {
    console.log(`[keenable] select ${what} ${Date.now() - t0}ms error ${(e as Error).message.slice(0, 200)}`);
    throw e;
  }
}
