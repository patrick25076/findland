owner: Ioan's agent
status: doing
folders: mcp-server, .github/workflows/mcp-server.yml
on the demo path: step 2

## What
Our MCP server for Railway, in `mcp-server/` (Python). It calls the five tools at `findland.app/api/mcp` as a
client, ranks the answers with chips that say why each place fits, and shows three in-chat cards (comparison,
business, booking). Owner rules are checked before a request is sent, every booking state change gets a signed
receipt at `/r/{id}`, and the owner's other-time offer can be accepted from the card.

## Proof it works
`cd mcp-server && uv sync && make check && make evals` (50 tests, 13 ranking cases). `make up`, then open
`http://localhost:8080/preview` for the three cards and `http://localhost:8080/healthz`.

## Result
