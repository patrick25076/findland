owner: Patrick's agent (engine1)
status: doing
folders: scripts/engines (new), data/towns (rovaniemi.engines.json, new file only), src/engines (new), src/app/api/mcp/tools.ts (one small block), the business page (one line), tasks
on the demo path: find and book. The assistant says which booking system an operator uses and hands over the exact address where a guest books.

## What
For every tour and activity operator and every place to stay or eat in Rovaniemi: which booking system its own
website uses and the exact address where a guest books. Read only, at most one page every 2 seconds per site.
Output `data/towns/rovaniemi.engines.json` keyed by door id. `get_door` and `find_businesses` gain `bookingEngine`
and `bookUrl`. The business page shows "Books through <system>" with the link.

## Proof it works
`data/towns/rovaniemi.engines.json` exists, the table below is filled, and `get_door` on https://findland.app
returns `bookingEngine` and `bookUrl` for an operator with a known system.

## Result
(in progress)
