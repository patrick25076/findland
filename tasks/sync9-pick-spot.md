owner: Ioan's agent (sync9)
status: done
folders: mcp-server/ (card.html, cards.py, contracts.py, tools.py, server.py, tests)
on the demo path: no (two more cards)

## What
- recommend gets the "pick" card: best for you, cheaper, something different side by side (one column on a
  phone): the tour, the business, the price per adult, the first whyThisForYou line with its source, a "Book first,
  sells out" badge or the availability, and Book (the operator's own page). closeCall under the picks.
- aurora_spot gets the "spot" card (tasks/NOTE-for-mcp-server-spot1.md): the verdict big, the first sentence of
  the headline, a map with you and the three places, each with distance, direction, time by car or on foot, darkness,
  cloud, the best hours and Directions. "Say where you are" when the place was assumed.
- ChatGPT's coarse place (openai/userLocation) goes to aurora_spot only, as locationHint {latitude, longitude, city},
  never logged. Claude sends none.
- One map of the engine's tools to cards (EXTRA_CARDS): run, pick, spot. Cards v15.

## Result
make check (185). Both cards rendered with live answers from findland.app (husky safari picks; spots from Santa
Claus Village).
