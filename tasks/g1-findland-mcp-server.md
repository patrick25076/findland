owner: Ioan's agent
status: done
folders: mcp-server, .github/workflows/mcp-server.yml
on the demo path: step 2

## What
Our MCP server for Railway, in `mcp-server/` (Python). It calls the five tools at `findland.app/api/mcp` as a
client, ranks the answers with chips that say why each place fits, and shows three in-chat cards (comparison,
business, booking). Owner rules are checked before a request is sent, every booking state change gets a signed
receipt at `/r/{id}`, and the owner's other-time offer can be accepted from the card.

## Proof it works
`cd mcp-server && uv sync && make check && make evals` (151 tests, 17 ranking cases). `make up`, then open
`http://localhost:8080/preview` for the three cards and `http://localhost:8080/healthz`.

## Result
Live at https://mcp.findland.app/mcp (Railway project findland, service findland-mcp, volume /data for receipts).
Ran: `make check` green (151 tests), `make evals` 17 of 17, `make smoke URL=https://mcp.findland.app` 6 of 6.
Real Claude, 3 Dec: three full bookings on the demo business (ask, owner says yes on the owner page, receipt
"Signature valid"). The card did not follow itself in Claude, so every answer that is not final tells the
assistant to keep checking `get_booking`, and the card shows "Check again" when it cannot call tools.
Live ranking: "northern lights", "see the northern lights", "aurora" and "aurora borealis experience" in Rovaniemi
all return Kuura Aurora Tours first; "sauna evening for six" returns a real sauna first.
Cards v4: glass over the pixel night sky, one row per business with "Ask the owner".
Not verified: the cards in ChatGPT, and the card following itself in a host that allows card tool calls.
Mocked: nothing on this side (sample businesses only when no FindLand app address is set).
Deploys: Railway's GitHub trigger does not fire for this service; after a ship, redeploy main by hand.
