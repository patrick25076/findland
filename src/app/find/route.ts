// findland.app/find?q=…: the home page's search box. Asks the live MCP server (find_businesses) and returns a
// short list the page can draw. Text in the results comes from business websites: the page shows it as text only.
import { connection } from "next/server";

const MCP = process.env.FINDLAND_MCP_URL ?? "https://mcp.findland.app/mcp";
const TIMEOUT_MS = 30000;

type Fact = { about?: string; value?: unknown; source?: string };
type Result = {
  id?: string; name?: string; town?: string; line?: string; bookable?: boolean; website?: string;
  reach_by?: string; facts?: Fact[]; offers?: unknown[];
};

const text = (v: unknown, max = 140) => (typeof v === "string" ? v : v && typeof v === "object" && "value" in v ? String((v as { value: unknown }).value) : "").slice(0, max);

export async function GET(request: Request) {
  await connection();
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 160);
  if (q.length < 3) return Response.json({ ok: false, say: "Type what you are looking for." }, { status: 400 });
  const started = Date.now();
  try {
    const res = await fetch(MCP, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "find_businesses", arguments: { query: q, town: /\b(helsinki|tampere|turku|oulu|espoo|levi|kallio)\b/i.test(q) ? undefined : "Rovaniemi" } } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await res.json();
    const sc = body?.result?.structuredContent ?? {};
    const results: Result[] = Array.isArray(sc?.data?.results) ? sc.data.results : [];
    console.log(`find mcp find_businesses ${Date.now() - started}ms ok ${results.length}`);
    return Response.json(
      {
        ok: sc.ok !== false,
        say: typeof sc.say === "string" ? sc.say : "",
        results: results.slice(0, 6).map((r) => ({
          name: text(r.name, 90),
          town: text(r.town, 40),
          line: text(r.line, 160),
          bookable: r.bookable === true,
          website: typeof r.website === "string" && /^https?:\/\//.test(r.website) ? r.website : "",
          offers: (Array.isArray(r.offers) ? r.offers : []).map((o) => text(o, 110)).filter(Boolean).slice(0, 2),
        })),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    console.log(`find mcp find_businesses ${Date.now() - started}ms error ${(e as Error).message}`);
    return Response.json({ ok: false, say: "The search is busy. Try again in a moment." }, { status: 502 });
  }
}
