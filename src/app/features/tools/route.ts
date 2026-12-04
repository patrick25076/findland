// findland.app/features/tools: the connector's live tool list for the tool explorer on /features. The connector
// refuses MCP calls from browsers, so this reads tools/list here (and openapi.json for which tools answer plain
// GET) and hands the page names, inputs and the first line of each description. Cached 5 minutes at the edge.
import { connection } from "next/server";

const MCP = "https://mcp.findland.app/mcp";
const OPENAPI = "https://mcp.findland.app/openapi.json";

type Schema = { properties?: Record<string, unknown>; required?: string[] };
type Tool = { name: string; description?: string; inputSchema?: Schema; annotations?: { readOnlyHint?: boolean } };

// The first sentence of a description, without the instructions meant only for the assistant.
const firstLine = (d = "") => {
  const s = d.replace(/\s+/g, " ").trim();
  const m = s.match(/^.{20,170}?[.!?:](\s|$)/);
  const line = (m ? m[0] : s.slice(0, 170).replace(/\s\S*$/, "")).trim().replace(/:$/, ".");
  return /[.!?]$/.test(line) ? line : `${line}.`;
};

async function toolsList(): Promise<Tool[]> {
  const r = await fetch(MCP, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  const text = await r.text();
  const json = text.trimStart().startsWith("{") ? text : (text.match(/^data: (.*)$/m)?.[1] ?? "{}");
  return (JSON.parse(json)?.result?.tools ?? []) as Tool[];
}

async function getTools(): Promise<Set<string>> {
  const r = await fetch(OPENAPI, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  const spec = (await r.json()) as { paths?: Record<string, unknown> };
  return new Set(Object.keys(spec.paths ?? {}).map((p) => p.replace(/^\/v1\//, "")));
}

export async function GET() {
  await connection();
  const t0 = Date.now();
  const [tools, gets] = await Promise.all([toolsList().catch(() => []), getTools().catch(() => new Set<string>())]);
  console.log(`features/tools: mcp tools/list + openapi, ${Date.now() - t0} ms, ${tools.length ? "ok" : "error"}`);
  if (!tools.length) return Response.json({ ok: false, tools: [] }, { status: 502, headers: { "cache-control": "no-store" } });
  // Tools in private testing (they say so, or belong to one that does) stay off the public page.
  const privateTools = new Set(tools.filter((t) => /private testing/i.test(t.description ?? "")).map((t) => t.name));
  for (let grew = true; grew; ) {
    grew = false;
    for (const t of tools) {
      if (privateTools.has(t.name)) continue;
      if ([...privateTools].some((p) => (t.description ?? "").includes(p))) { privateTools.add(t.name); grew = true; }
    }
  }
  const isPrivate = (t: Tool) => privateTools.has(t.name);
  const out = tools
    .filter((t) => /^[a-z][a-z0-9_]{1,63}$/.test(t.name) && !isPrivate(t))
    .map((t) => {
      const props = Object.keys(t.inputSchema?.properties ?? {});
      const req = t.inputSchema?.required ?? [];
      return {
        name: t.name,
        line: firstLine(t.description),
        required: req.filter((k) => props.includes(k)),
        optional: props.filter((k) => !req.includes(k)),
        readOnly: t.annotations?.readOnlyHint === true,
        get: gets.has(t.name),
      };
    });
  return Response.json(
    { ok: true, at: new Date().toISOString(), count: out.length, tools: out },
    { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
