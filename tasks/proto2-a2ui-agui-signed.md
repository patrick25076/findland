owner: Ioan's agent (proto2)
status: done
folders: mcp-server/ (agentui.py, a2a.py, discovery, main, tests)
on the demo path: no (protocols for agent front-ends and judges who look)

## What
- A2UI v0.8: every answer can be drawn as declarative UI (a card: heading, the first sentence, key lines,
  https-only buttons). A2A answers carry it as data parts (application/json+a2ui); the agent card declares the
  A2UI extension.
- AG-UI: POST /ag-ui takes a RunAgentInput and streams RUN_STARTED, the tool call, its result, the answer text,
  the A2UI surface (CUSTOM "a2ui") and RUN_FINISHED. Read tools only; plain word rules pick the tool.
- A2A now answers every read tool (data part naming it, or text routed by the same rules).
- GET /.well-known/findland-tools.json: a SHA-256 per tool (name, description, input schema), signed with the
  receipt key (Ed25519).
Still not here: WebMCP lives on the website (offered to the landing-page session, using GET /v1/{tool}).

## Result
make check (178, incl. tests/test_agentui.py).
