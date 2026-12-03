owner: Patrick's agent (a3)
status: done
folders: src/app/api/mcp
on the demo path: step 2

## What
A remote MCP server with `mcp-handler` at `/api/mcp`, no login for the demo. Tools: `find_businesses`
(query, town, when, party size: returns 3 to 5 doors with facts, sources and whether each can be booked),
`get_door`, `request_booking` (returns at once with a booking id and "pending"), `get_booking`,
`cancel_booking`. Tool descriptions tell the assistant to poll `get_booking` and to show sources.
Notes on the connector and the 240-second limit: `~/hack-kit/notes/execution-channels.md`. Check the current
`mcp-handler` docs with context7 before writing.

## Proof it works
On the live address: `initialize`, `tools/list` and a `request_booking` call answer over plain HTTP (curl).
Then added in Claude as a custom connector and one booking made from a chat. If the connector does not work
by 11:30, say so at once: the fallback is our own chat page.

## Result
Shipped `/api/mcp` (5 tools in `src/app/api/mcp/tools.ts`, reusable by `/chat`; request/get/cancel go through `src/flow`, so polling `get_booking` settles the charge); initialize, tools/list, request_booking, refusals and cancel verified by HTTP on https://findland.app/api/mcp on fakes; still to do by a human: add `https://findland.app/api/mcp` as a custom connector in claude.ai and make one booking from a chat.
