# Note for Ioan (mcp-server): three small things from join1, 4 December

Nothing here was changed in `mcp-server/`. These are requests.

## 1. Pass on who is calling, so the numbers at findland.app/stats are true (most urgent)

Today every call reaches `https://findland.app/api/mcp` from your server with `user-agent: findland-mcp/0.1`
and your server's address. So the app cannot tell ChatGPT from Claude, and cannot count callers. Until this
is in, /stats shows every call under "other assistants" and says plainly that it cannot count callers.

Please add three request headers in `upstream.py` on each upstream call (they change per call, so they
cannot sit in the client's fixed headers):

| Header | Value | Example |
|---|---|---|
| `x-findland-client` | the caller's own User-Agent, what `client_label(ctx)` already returns | `openai-mcp/1.0.0` |
| `x-findland-caller` | a one-way mark of the caller, never the raw address: the first 32 hex characters of SHA-256 of the address `caller_of(ctx)` returns | `9f2c41d0a7b3e85566f01c2d3e4f5a6b` |
| `x-findland-internal` | `1` when the call is one of ours: your smoke test, your evals, a warm-up, or a caller whose User-Agent is `check` | `1` |

What the app does with them (`src/stats/count-calls.ts`): the client header is sorted into ChatGPT, Claude or
other. The caller mark is hashed again with a secret that changes every day and goes into a HyperLogLog, so
only a count is stored. A call with `x-findland-internal` is not counted at all.

A better mark, if you have 10 more minutes: ChatGPT and Claude both call from their own servers, so one
address can be many people. If the tool call's `_meta` carries a stable anonymous user id (ChatGPT documents
`openai/subject` for this; I did not test it), hash that instead of the address, and fall back to the
`mcp-session-id`, then to the address.

Answer shape: nothing changes in any tool answer.

## 2. Expose two tools the app already has

The connector lists 6 tools (find_businesses, get_business, request_booking, get_booking, answer_offer,
cancel_booking). The app at `/api/mcp` also has these, and people on the train will ask for exactly this:

- `find_outdoor_places` (free public outdoor places from Lipas). Arguments: see `OutdoorInput` in
  `src/outdoor/tool.ts`. Example ask: "a free outdoor thing to do in Rovaniemi". Today the connector answers
  that with paid businesses (a 99 euro snow sauna came first when I tried it at 10:00).
- `compare_offers` (one table per kind of offer, with prices and sources). Arguments: `CompareInput` in
  `src/compare/answer.ts`. Example ask: "compare husky safaris in Rovaniemi".
- `aurora_outlook` landed on the app today (aurora1): "northern lights tonight".

Until these are exposed, the fifth example on /connect is a reindeer farm visit, and "northern lights
tonight" on /connect asks for a tour, which works.

## 3. Old ChatGPT wording on the site (your files, not touched)

OpenAI renamed the menu. The help page read on 4 December says: open chatgpt.com/plugins, press the plus
button, "Add custom MCP server", no Developer Mode needed
(https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

- `public/edition/connect.js`: the note "In ChatGPT: Settings, then Connectors, then Create" is the old path.
- `src/edition-site/shell.ts` and the home hero: the "Add to ChatGPT" and "Try in ChatGPT" buttons open
  `https://chatgpt.com/#settings/Connectors`. Suggested: point both at `/connect`.
