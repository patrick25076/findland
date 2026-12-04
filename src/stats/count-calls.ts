// The one hook in the MCP route: wraps the handler, and after the answer is sent adds one count per tool call.
// It reads only the tool name from the request, never the arguments.
import { after } from "next/server";
import { callerHash, clientNameOf, recordCall } from "@/stats/usage";
import { isTeamPass } from "@/safety/team-pass";

type Handler = (req: Request) => Promise<Response> | Response;

// Our own scripts and test clients name themselves ("check", "lap1-check", "final2-review", "findland", "node",
// "curl"). They are left out of /stats completely, even when nobody remembered to send x-findland-internal.
const OWN_TEST = /(^|[^a-z])(check|test|smoke|probe|review|e2e|curl|wget|node|undici|python-requests|python-httpx|httpx)([^a-z]|$)|^findland(-compare)?(\/|$)/i;
export const ownTest = (label: string): boolean => OWN_TEST.test(label.trim());

// Who is calling, as far as the request says. Ioan's connector server (user agent findland-mcp) calls for
// everyone from one address, so it has to pass on the assistant's name (x-findland-client) and a mark of
// the caller (x-findland-caller). Without the mark the call is counted, the caller is not. ChatGPT and Claude
// calling the app directly come from their own servers, whose addresses change from call to call: an address
// there is not a person, so it is never counted as a caller either (it made every call a new caller).
export function whoCalls(h: Headers): { internal: boolean; label: string; who: string | null } {
  const agent = h.get("user-agent") ?? "";
  const label = h.get("x-findland-client") ?? agent;
  const viaConnector = agent.startsWith("findland-mcp");
  const mark = h.get("x-findland-caller");
  const address = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  return {
    internal: h.has("x-findland-internal") || ownTest(label),
    label,
    who: mark ? `mark:${mark}` : viaConnector || clientNameOf(label) !== "other" ? null : address,
  };
}

function toolNames(body: unknown): string[] {
  const list = Array.isArray(body) ? body : [body];
  return list
    .filter((m): m is { method: string; params?: { name?: unknown } } => !!m && typeof m === "object" && (m as { method?: unknown }).method === "tools/call")
    .map((m) => (typeof m.params?.name === "string" ? m.params.name : "unknown"));
}

function byTeam(body: unknown): boolean {
  const list = Array.isArray(body) ? body : [body];
  return list.some((m) => isTeamPass((m as { params?: { arguments?: { pass?: unknown } } } | null)?.params?.arguments?.pass));
}

export function countCalls(handler: Handler): Handler {
  return async (req) => {
    if (req.method === "POST") {
      try {
        const from = whoCalls(req.headers);
        const body: unknown = from.internal ? null : await req.clone().json();
        // sec1: a call with one of the team's codes (TEAM_PASSES) is internal. Only that one argument is looked at.
        const tools = from.internal || byTeam(body) ? [] : toolNames(body);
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
