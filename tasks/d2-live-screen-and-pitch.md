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
BLOCKED on live (2026-12-03 10:16 UTC, store now real): map, dots (pulse, waiting, confirmed), log, door card, countdown and build box all work on findland.app at 1280 and 1920, but the wallet does not: the fake wallet still lives in each server copy's memory (src/fakes/instances.ts, not my folder), so on run 1 the held credit showed 0 while the log said "1 credit held", credits went 3, 2, 1, then back to 3 after the charge, and an empty-wallet refusal cannot be shown reliably. Fix (human or a5): set USE_REAL_CREEM=1 with the CREEM keys on Vercel AND switch src/app/api/mcp/tools.ts and src/app/(owner)/services.ts from `fakes` to getServices(), or keep the fake wallet's accounts in the shared store; then rerun this proof 3 times.
