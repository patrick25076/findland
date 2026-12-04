owner: Ioan's agent (sync12)
status: done
folders: mcp-server/ (new: coaches.py, ice.py, ski.py, ski_build.py, stats.py, data/ski_lapland.json and their tests; changed: townnow.py, towns.py, tools.py, board.py, feeds.py, nature.py, server.py, agentui.py, card.html, README.md, pyproject.toml, uv.lock), README.md
on the demo path: yes (town_now and the board answers)

## What
- All of Lapland: town_now takes any of the 20 towns in towns.py (trains into the nearest station, the town's road
  camera and road weather, daylight at its own latitude or "the sun does not rise", its owner's live stream where
  one exists). A typo in a town name still finds it. A night train that comes in tomorrow says "tomorrow".
- Four new read tools on the board card: coach_route (coaches and trains between Lapland towns, Digitransit's
  Finland planner, same key), ice_near (SYKE measured ice, always with "never a promise that ice is safe"),
  ski_areas (OpenSkiMap: km of downhill and lifts, never run counts or openings; Ruka and Syöte marked just south
  of Lapland), town_busy (Visit Finland / Statistics Finland hotel nights, rooms full, room price, by month).
- sights_near and nature_near take a town. Parks: 250 km, national parks first (Oulanka, Pallas, Urho Kekkonen,
  Lemmenjoki now show).
- Fixes from the edge-case run: the roads sentence carries the forecast; a read tool whose source is down no longer
  says "booking service"; whats_on and bus_route name a wrong or far date; FMI credited on the snow line; no bus at
  night says taxi; the "planner switched off" refusal is one clear sentence.
- Instructions: a question with no place is about Lapland. Descriptions say "use this, not a web search".
- cryptography 46.0.7 to 51.0.1.

## Result
make check (388 tests). Cards v18. Live, locally: ice near Rovaniemi and Kilpisjärvi, ski areas near Levi, ten national parks,
town_now for Levi, Saariselkä, Utsjoki, Kemi.
- coach_route: the same place twice is refused with the airport hint; an airport trip with no timetable points to the airport bus.
