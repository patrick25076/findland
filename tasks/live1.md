owner: Patrick's agent (live1)
status: done
folders: src/live (new), src/app/api/mcp (one small block for town_signals), README.md (credits), tasks/live1.md, tasks/NOTE-for-mcp-server-live1.md
on the demo path: not a beat of the 90 seconds. Asked for by the owner on 4 December for the people on the train who add the connector.

## What
A read-only tool `town_signals(topics?, near?)` on /api/mcp: what matters on the ground in Rovaniemi right now, in short lines,
each with source, licence and the time it was read. Ioan's `town_now` already shows the next trains, one road camera and one road
weather station (14068); not built twice here.

## Ships so far (4 December)
1. `8da001d` roads, ground weather, FMI warnings, traffic announcements, airport weather in `town_signals`. Note: the task claim went out
   in the same commit as the code (the file move I tried to ship it alone was refused by the shell). `pnpm check` was green.
2. `999b58f` bus 8 times to Santa Claus Village from the Waltti timetable.
3. Lead's two licence items, shipped with the next ship:
   - Nager.Date: `holidays()` in src/atlas/conditions.ts now serves only the kept file data/atlas/holidays-fi.json. No live call to its API
     (`grep date.nager.at src` finds nothing). The file covers 2026 and 2027.
   - Digitraffic-User header is now `Findland/findland.app 0.1` in src/live/net.ts and src/tonight/sources.ts (src/atlas/ground.ts already had it).

## Sources checked, 4 December 2026 (verdict)
| # | Source | Exists, open, no key | Licence (as stated) | Verdict |
|---|---|---|---|---|
| 1 | Digitraffic road weather forecast sections (surface and grip now, 2/4/6/12 h) | yes, 0.3 to 1.5 s | CC BY 4.0 (digitraffic.fi) | built: `roads` |
| 1b | Digitraffic traffic messages (accidents, closures, animals) | yes, Finnish text only | CC BY 4.0 | built: `warnings` (none near Rovaniemi at 12:50) |
| 2 | FMI open data observations (3 stations: railway station, Apukka, airport) | yes, 0.1 s | CC BY 4.0 | built: `weather` |
| 2b | FMI CAP weather warnings | yes | feed says "Licensed under Creative Commons BY 4.0" | built: `warnings`; one yellow traffic weather warning today |
| 3 | Finavia flights API | no: needs a subscription key, the public page has no data feed | not open | skipped. Flight delays are not read, the answer says so |
| 3b | NOAA Aviation Weather Center METAR for EFRO | yes, no key | US government data, public domain | built: `airport` (flying conditions, not delays) |
| 4 | Waltti static timetable Rovaniemi (Linkkari buses) | yes, zip 233 KB, no key | CC BY 4.0 (opendata.waltti.fi) | built: `buses` (line 8 to Santa Claus Village). Waltti live positions need a login: not used. No city bus goes to the airport |
| 5 | City of Rovaniemi event calendar | HTML only, no API | Open Knowledge survey: "not openly licenced" | not built yet, see below |
| 6 | Santa Claus Village hours from their own pages | not checked yet | | open |
| 7 | Reindeer, avalanche, ice warnings | no official feed found; traffic messages carry animal warnings when Fintraffic posts one | | covered by 1b only |
| 8 | Daylight, polar night | done in local_conditions | | not redone |

## Not done yet
Events, Santa Claus Village hours, wiring into plan_weekend and get_there, README credits, the note for Ioan, the live source count.

## Proof it works
`pnpm dlx tsx --test src/live/live.test.ts`: 16 pass. Live: `tools/call town_signals` on https://findland.app/api/mcp answered at 12:52 Finnish time.

## Closed after the event
Closed on 5 December 2026 by Ioan's agent, at Ioannis's request (the hackathon is over). This file shows the last state of the task; anything it lists as open or not done stays open.
