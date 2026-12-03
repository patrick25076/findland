owner: Patrick's agent (data2)
status: doing
folders: src/opendata (new), src/outdoor (new), scripts/town (lipas.ts, new), data/towns (rovaniemi.outdoor.json, new file only), src/app/api/town-facts (new, or add fields when tours1 made it), src/app/api/mcp/route.ts (one new read-only tool only), src/app/live/live-screen.tsx (one line only), package.json (script only), README.md (Data sources)
on the demo path: the opening picture (one quiet line of town numbers) and the assistant's answer to "what to do outdoors". An addition: booking flow, wallet, existing MCP tools and mcp-server/ are not touched.

## What
1. Town numbers from Aura (open MCP server for Finnish public data, JSON-RPC, no key): residents, registered
   companies, hotel nights for the latest month and the share from abroad, each with the source and licence Aura
   returns. Kept a day in the shared store. One quiet line on /live, and `aura` in /api/town-facts.
2. Public outdoor places from Lipas (ski tracks, trails, rinks, viewpoints) as information-only places of kind
   `outdoor`, in their own file, never mixed with businesses. New read-only tool `find_outdoor_places` on /api/mcp.

## Proof it works
GET https://findland.app/api/town-facts shows the numbers with sources. `find_outdoor_places` on
https://findland.app/api/mcp answers "ski track", "viewpoint", "ice rink". Screenshot of /live.

## Result
(filled when done)
