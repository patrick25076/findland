# Note for the mcp-server owner: the "confirm first" sentences were changed (3 Dec, 17:00)

The project owner asked for no friction between "Ask the owner" and the phone ringing. ChatGPT was stopping to
ask the user to confirm (he saw a Submit step) because two texts told it to:

- `src/findland_mcp/tools.py`, `request_booking` description: "First confirm the service, the time, the party
  size and the guest's name with the user."
- `src/findland_mcp/server.py`, `INSTRUCTIONS`: "confirm the details with the user, then request_booking".

Both now say: call `request_booking` at once when the user asks to book or presses Ask on a card, no
confirmation; with no time or party size, assume tomorrow at 10:00 for 2, name Guest, and say so.
Only these two strings changed. `make -C mcp-server check` passes (154 passed, 1 skipped). Nothing else in
`mcp-server/` was touched.

Still yours, if you have ten minutes: the card's Ask button sends a chat message and the assistant then calls
the tool. Calling `request_booking` straight from the card (tools/call from the UI, where the host allows it)
would start the call one model turn earlier. ChatGPT may also show its own "allow this action" prompt for a
write tool: pressing "always allow" once before the demo removes it.
