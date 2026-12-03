owner: Patrick's agents
status: doing
folders: src/find, src/app/api/mcp, src/store
on the demo path: step 2

## What
`find_businesses` takes about 19 seconds on a fresh search because every door is built live from Keenable.
Answer from what we already have first: the prebuilt town file (`data/towns/rovaniemi.json`, 82 doors)
matched by kind of business and words in the query, then doors already in the shared store. Build live from
Keenable only when fewer than three results are found, and keep that live build in the shared store for
15 minutes, keyed by query and town. Tool names, arguments and result shape of `/api/mcp` stay exactly as
they are (the `mcp-server/` client calls them). Claimed doors with credits still rank before information-only
doors, and a claimed demo business is never hidden by the cache.

## Proof it works
On the live address, time `find_businesses` for "husky safari" in Rovaniemi and for "plumber", five times
each: under 2 seconds when the town file has matches. Print the times.

## Result
