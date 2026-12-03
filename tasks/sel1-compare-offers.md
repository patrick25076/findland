owner: Patrick's agent (sel2)
status: doing
folders: src/compare, scripts/compare, src/app/api/mcp, src/app/live, tasks
on the demo path: step 1 (what an assistant can answer about a whole town before it books)

## What
One table per kind of offer in Rovaniemi (husky safaris, northern lights tours, reindeer farm visits, saunas),
a row per business: price per adult, duration, group size, what is included, how to book, each value with the
page it came from. Built in the background by a script with Keenable SELECT, stored in the shared store,
refreshed at most once an hour. Read by a new optional tool `compare_offers(kind, town)` on /api/mcp and by a
"Compare" table on /live.

## Proof it works
- `pnpm dlx tsx --env-file-if-exists=.env.local scripts/compare/build.ts` prints row counts and build times for the four tables.
- Three values checked by hand against their source pages.
- `compare_offers` on https://findland.app/api/mcp answers in under 1 second.
- https://findland.app/live shows the Compare table.

## Result
(filled when done)
