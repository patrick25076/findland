owner: Patrick's agent d3
status: done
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
Done: on findland.app/chat Claude Sonnet 5.5 booked Northwind Husky Farm for 2 on Friday 11:00 (booking 11020f1c), all tool calls with sources on the page, owner confirmed on /r/11020f1c which showed 11:00, chat then showed in_window; fixed on the way: times now carry the Helsinki offset, before that the owner page showed 2 hours late.
