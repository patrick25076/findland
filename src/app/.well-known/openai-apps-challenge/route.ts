// OpenAI's domain check for the plugin directory: the portal shows a token, and this address must answer with
// exactly that token as plain text. findland.app is the parent domain of the connector (mcp.findland.app).
// Off until the lead sets OPENAI_APPS_CHALLENGE on Vercel: without it the answer is 404.
import { connection } from "next/server";

export async function GET() {
  await connection();
  const token = process.env.OPENAI_APPS_CHALLENGE?.trim();
  if (!token) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(token, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
