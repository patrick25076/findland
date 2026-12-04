owner: Ioan's agent (sync11)
status: done
folders: mcp-server/ (new: board.py, feeds.py, fmi.py, events.py, sights.py, nature.py, transit.py and their tests; changed: tools.py, server.py, cards.py, card.html, contracts.py, config.py, main.py, agentui.py, README.md), README.md
on the demo path: no (more answers in the chat)

## What
- One card for many answers: `board` (board.py). A headline, tags, a small chart, a map of numbered places, rows
  with links and credited photos, and the sources; each answer fills what it has. Every app tool with no card of its
  own now gets a board built from any list of named things in its answer, so a new app tool shows as a card the
  minute it ships. town_signals has its own board (roads by place, the weather warning, the line 8 times). Cards v17.
- Four new read tools on the connector's own open data, all on the board card:
  whats_on (Visit Rovaniemi events: names, dates, places and links only, read with the 5 s pause their robots.txt
  asks, kept 6 h), sights_near (Wikidata, Wikimedia Commons photos only with author and licence), nature_near
  (SYKE and Metsähallitus protected areas), bus_route (Digitransit Waltti, `DIGITRANSIT_KEY`; says when it was read).
- FMI: snow depth on "Rovaniemi right now" and the magnetometer (is the aurora active nearby now) on the aurora card.
- The slow feeds (events, sights, parks) are read once at start. INSTRUCTIONS and the A2A word rules know the new tools.
- Connector README brought up to date (every tool, every card, the bus key, all data credits).

## Result
make check (263). Boards rendered with live events, sights, parks and roads.
- After the deploy: the first tool list could miss the app's newer tools (a 3 s wait on a cold start). Now 6 s, and
  the list is read once at start. town_signals says the warning and the first road.
- No city bus stops at Rovaniemi airport: bus_route now says to take the airport bus or a taxi instead of a long
  walk to a stop, and any trip with more than 15 minutes on foot says the minutes.
