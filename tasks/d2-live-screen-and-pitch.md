owner: Patrick's agent (d2)
status: doing
folders: src/app/live, src/app/town
on the demo path: every step is shown here. This is the picture people remember.

## What
One screen, `/live`, readable from three metres, dark, calm, no decoration that does not carry information.
- Centre: a map of the town (MapLibre GL with free tiles, no key). Every door from `data/towns/<town>.json` is
  a dot. Grey = information only. Green = claimed and bookable. A dot pulses when an assistant asks about it
  and turns bright while a booking is waiting for the owner.
- Top line, big: "<N> businesses in <town> can now be found by AI assistants. <M> take bookings."
- Right: the live log. Every tool call, owner answer, charge and refusal, newest on top, in plain words.
- Bottom left: the business in focus as its card (logo, services, hours, each fact with its source).
- Bottom right: its wallet: credits, held, and a countdown while the cancel window runs.
- A "build a town" box: type a town, dots appear one by one as doors are built (uses `/api/town/build`).
Use the `frontend-design` skill. Data comes only through `getServices()` and the town file. Poll every second.
The pitch, video and README are Daniel's, not this task.

## Proof it works
On the live address: the map shows the town's doors; one booking made from Claude or `/chat` moves across
the screen (pulse, waiting, confirmed, countdown, credit taken) and an empty wallet shows the refusal.
Screenshots at 1280 and 1920 wide. The whole demo path runs on `/live` three times in a row.

## Result
BLOCKED again (2026-12-03 10:25 UTC): /api/health now shows wallet, store and door builder real and /live reads the real CREEM wallet, but the MCP tools and owner pages still import the per-server FakeWallet (`fakes` in src/app/api/mcp/tools.ts line 23 and src/app/(owner)/services.ts line 7, not my folders), so on findland.app `request_booking` for door-northwind-huskies was accepted while its CREEM wallet shows 0 credits (booking 6c8ce2d5, cancelled after), meaning the refusal and the charge cannot be shown; fix for the a3/d1 owner: make `defaultServices()` return `getServices()` and use `getServices()` in (owner)/services.ts, then rerun this proof 3 times, nothing in /live has to change.
