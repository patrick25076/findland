owner: Patrick's agent d3
status: doing
folders: src/app/chat
on the demo path: step 2, as the fallback if the connector inside Claude does not work

## What
Our own small chat page at `/chat`: a guest types "Book a husky safari for 2 on Friday at 10", Claude (Anthropic
SDK, tool use) calls the SAME five tools as the MCP server by importing the same tool functions, and the page
shows each tool call and the result as it happens, with the sources of the facts. Load the `claude-api` skill
before writing the model call. Key: `ANTHROPIC_API_KEY` from the hackathon credits.

## Proof it works
On the live address: one booking made from `/chat` on fakes, the tool calls visible on the page, and the
booking shows up on the owner's confirm page.

## Result
BLOCKED on env, status stays doing. Shipped /chat (src/app/chat): Claude Sonnet 5.5 with tool use calls the same five functions as /api/mcp (imported from its tools.ts), every call and result streams onto the page with fact source links and a link to the owner's confirm page; get_booking waits up to 20 s server side while the owner has not answered. Without ANTHROPIC_API_KEY a fixed offline script walks the same tools. Proof: on localhost the full path works (chat booking, confirmed on /r/<id>, chat shows in_window). On findland.app the chat runs and makes the request (offline mode), but /r/<id> is 404 because /api/health/store says memory, not shared. Needed on Vercel: ANTHROPIC_API_KEY, and the Upstash pair (KV_REST_API_URL/TOKEN) from task s1; then rerun the proof, nothing in /chat has to change.
