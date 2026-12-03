owner: Patrick's agent (data2)
status: done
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
Shipped in 2fec99d. Ran: `pnpm check` green (inside `pnpm ship`), /live opened locally and screenshot looked at,
https://findland.app/api/town-facts and https://findland.app/api/mcp called on the live address. Nothing is faked.

Live numbers (https://findland.app/api/town-facts, `aura`), each with Aura's source and licence:
- 66,191 residents (31 Dec 2025), Tilastokeskus, CC BY 4.0, statfin vaerak/11ra.px
- 3,663 registered companies (27 Sep 2026), Patentti- ja rekisterihallitus (PRH), CC BY 4.0
- 54,872 hotel nights in Oct 2026, 32,312 from abroad = 58.9 %, preliminary, Tilastokeskus, Creative Commons Attribution 4.0, statfin matk/11lm.px
Line on /live: "Rovaniemi: 66,191 residents, 3,663 registered companies, 54,872 hotel nights in Oct 2026 (59 % from abroad, preliminary)."

Outdoor: 183 of Lipas's 520 Rovaniemi sites kept (90 not active, 241 not an outdoor type, 6 owned by a company or
private person): 31 ski tracks, 1 cross-country ski centre, 46 ice rinks and skating fields, 10 bird and viewing
towers, 30 lean-to shelters, 22 swimming spots, 24 trails and routes, 8 official snowmobile routes and others.
File `data/towns/rovaniemi.outdoor.json`, rebuilt by `pnpm town:lipas rovaniemi`. Kind `outdoor`, `bookable: false`,
ids `lipas-<id>` that are never doors, so they cannot be claimed or booked. Not on the map (no restyle).

Spot checks against https://api.lipas.fi/v2/sports-sites/<id>: Keskuskentän latu 524468 (ski track, 1 km, city,
start 66.5006318 25.7224489), Koivusaaren lintutorni 621198 (bird tower, 66.5146533 25.734269), Vanhatorin
luistelukenttä 503403 (skating field, 66.5043834 25.7346529). All equal the file.

Open points:
- `find_outdoor_places` is on /api/mcp only. The connector at mcp.findland.app (mcp-server/, not touched) does not
  pass it on yet; its owner can add it as one read-only tool.
- /api/town-facts was created here before tours1 shipped theirs: tours1 adds their funnel fields next to `aura` and `outdoor`.
- A local dev run wrote a few find_outdoor_places lines into the shared live log at 14:55.
