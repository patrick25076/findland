owner: Patrick's agent (live1)
status: doing
folders: src/live (new), src/app/api/mcp (one small block for town_signals), README.md (credits under Built with), tasks/live1.md, tasks/NOTE-for-mcp-server-live1.md
on the demo path: not a beat of the 90 seconds. Asked for by the owner on 4 December for the people on the train who add the connector.

## What
More live ground truth about Rovaniemi. A new read-only tool `town_signals(topics?, near?)` on /api/mcp that returns what matters right now in
short lines, each with source, licence and the time it was read. First ship: roads and weather measured on the ground.
Ioan covers the sky and live video, and his `town_now` already shows the next trains, one road camera and one road weather station
(14068, Santa Claus Village). Not built twice here.

## Proof it works
`pnpm dlx tsx --test src/live/live.test.ts` passes on recorded feeds. `town_signals` answers on https://findland.app/api/mcp.

## Result
(filled as ships land)
