owner: Patrick's agent (d2)
status: done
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
Done (2026-12-03 11:45 UTC), proof 3 of 3 on findland.app with door-demo-business on the real CREEM test wallet: three bookings confirmed on the owner page each took the 3 credit fee exactly once (45, 42, 39, 36; repeat get_booking calls moved nothing), and three requests at 0 credits were each refused with "wallet empty: the door is paused until the owner tops up"; /live showed request, owner yes, hold, charge and refusal, screenshots in docs/live (1280 and 1920).
