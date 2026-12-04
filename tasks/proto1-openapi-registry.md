owner: Ioan's agent (proto1)
status: done
folders: mcp-server/ (rest.py, discovery, a2a, main, tests), README.md
on the demo path: no (discovery for agents and judges who look)

## What
- GET /openapi.json (OpenAPI 3.1) and GET /v1/{tool}: every read tool as plain HTTP, same limits and answers as
  MCP, open CORS without credentials. Writes stay on MCP.
- GET /server.json: the server as the MCP Registry lists it.
- GET /.well-known/agent.json: the older A2A address, the same card as /.well-known/agent-card.json.
- llms.txt links both. README tagline: the wider claim, starting as a travel agent for Rovaniemi.

## Result
make check (173, incl. tests/test_rest.py); live check after the Railway deploy.
