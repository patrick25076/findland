// The one hook in the MCP route: wraps the handler, and after the answer is sent adds one count per tool call.
// It reads only the tool name from the request, never the arguments.
import { after } from "next/server";
import { callerHash, clientNameOf, recordCall } from "@/stats/usage";

type Handler = (req: Request) => Promise<Response> | Response;

// Who is calling, as far as the request says. Ioan's connector server (user agent findland-mcp) calls for
// everyone from one address, so it has to pass on the assistant's name (x-findland-client) and a mark of
// the caller (x-findland-caller). Without the mark the call is counted, the caller is not.
export function whoCalls(h: Headers): { internal: boolean; label: string; who: string | null } {
  const agent = h.get("user-agent") ?? "";
  const label = h.get("x-findland-client") ?? agent;
  const viaConnector = agent.startsWith("findland-mcp");
  const mark = h.get("x-findland-caller");
  const address = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  return {
    internal: h.has("x-findland-internal") || label.trim().toLowerCase() === "check",
    label,
    who: mark ? `mark:${mark}` : viaConnector ? null : address,
  };
}

function toolNames(body: unknown): string[] {
  const list = Array.isArray(body) ? body : [body];
  return list
    .filter((m): m is { method: string; params?: { name?: unknown } } => !!m && typeof m === "object" && (m as { method?: unknown }).method === "tools/call")
    .map((m) => (typeof m.params?.name === "string" ? m.params.name : "unknown"));
}

export function countCalls(handler: Handler): Handler {
  return async (req) => {
    if (req.method === "POST") {
      try {
        const from = whoCalls(req.headers);
        const tools = from.internal ? [] : toolNames(await req.clone().json());
        if (tools.length) {
          after(async () => {
            const client = clientNameOf(from.label);
            const hash = from.who ? await callerHash(from.who, client).catch(() => null) : null;
            await Promise.all(tools.map((t) => recordCall(t, hash, client)));
          });
        }
      } catch {
        // A body that is not JSON is the handler's problem, not the counter's.
      }
    }
    return handler(req);
  };
}
