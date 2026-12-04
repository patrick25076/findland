owner: Patrick's agent (spot1)
status: doing
folders: src/spot (new), scripts/spot (new), data/spot (new), src/app/api/spot-map (new), src/app/api/mcp (one small block for aurora_spot), src/app/privacy (one sentence), tasks
on the demo path: not a beat of the 90 seconds. Asked for by the owner on 4 December for the people on the train who add the connector.

## What the docs say about location (read on 4 December 2026)

ChatGPT (OpenAI Apps SDK)
- Every tool call from ChatGPT can carry `params._meta["openai/userLocation"]`: a coarse hint with `city`, `region`, `country`,
  `timezone`, `latitude`, `longitude` (the numbers can arrive as strings). Also `_meta["openai/locale"]` and `_meta["openai/userAgent"]`.
  Source: https://developers.openai.com/apps-sdk/reference (table "_meta fields on tool descriptor", row `openai/userLocation`,
  "Coarse location hint").
- The same page: these are "hints only; servers should never rely on them for authorization decisions and must tolerate their absence".
  The sample code on that page reads `_meta["openai/userLocation"]` inside the tool handler and falls back to "your area".
- The hint is optional. A real call captured by a developer showed it on a normal `tools/call`:
  https://community.openai.com/t/meta-field-now-missing-from-tools-call-post-request-from-openai/1368275
  (the same thread shows it going missing in some sessions: so the tool must work without it).
- A card (widget) is a sandboxed iframe (https://developers.openai.com/blog/15-lessons-building-chatgpt-apps). The MCP Apps standard has a
  `_meta.ui.permissions.geolocation` request, but it is only a request to the host: the host "may honor it, ignore it, block it"
  (https://sunpeak.ai/blogs/mcp-app-permissions-camera-microphone-geolocation-clipboard). OpenAI's own pages that I read do not promise
  `navigator.geolocation` inside a card, and developers report that camera and clipboard requests are not delegated in some sessions
  (https://community.openai.com/t/camera-never-delegated-to-widget-iframe-sandbox-permissions-only-lists-microphone-no-prompt-notallowederror-regression-worked-1-week-ago/1387733).
  Verdict: a card may TRY to ask the browser for the precise position, but must never depend on it. Plan: use the app's coarse hint,
  else ask in words, and treat a precise position from the card as a bonus.

Claude
- A remote connector is called from Anthropic's cloud, not from the user's device
  (https://support.claude.com/en/articles/11175166-about-custom-connectors-remote-mcp), so our server cannot see the user's IP or place.
- The Claude connector pages I read (https://claude.com/docs/connectors/building, /authentication) document no location field in a tool
  call. Verdict: for Claude the place must come from the argument (a place name, or numbers the assistant got from the user). The tool
  then asks the assistant to ask the user where they are.

What the tool does with this: place from the argument (resolved on our own data first), else the hint (`locationHint` argument or the
`openai/userLocation` hint in the request), else it asks. The location is used for that one call, never stored, never logged finer than
1 km (in fact never logged at all), and /privacy says so.

## Result
(filled in as it ships)
