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
Shipped `/live` (map of 83 Rovaniemi doors from `data/towns/rovaniemi.json`, live log, door card, wallet with countdown, build-a-town box); full path (pulse, waiting, confirmed, countdown, 3 credits taken, refusal) proven locally at 1280 and 1920. BLOCKED on live: the store is still in memory on Vercel (`USE_REAL_STORE` off, no Upstash keys), so a booking shows on one copy of the app and is gone on the next; the human must connect Upstash and set `USE_REAL_STORE=1`, then rerun the proof 3 times. Build-a-town box needs f1's `/api/town/build` (404 today). Map worker loads from jsdelivr.
