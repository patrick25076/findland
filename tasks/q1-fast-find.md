owner: Patrick's agents
status: done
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
Shipped `src/find/fast-find.ts`, called by `find_businesses`: town file first (kind of business, then words), store doors second (they win over the file, so a claimed door shows as claimed), live Keenable build only under 3 results, its door ids kept 15 minutes in the store under `findland:cache:find:<words>|<town>`. Tool names, arguments and result shape unchanged. Live on findland.app, 5 calls each: "husky safari" in Rovaniemi 1.73, 0.45, 0.41, 0.44, 0.41 s (was 6.9 s); "plumber" 0.69, 0.42, 0.41, 0.39, 0.42 s (was 13.1 s and returned Forbes and Indeed, now Rovaniemi plumbers). Claimed doors with credits come first in both (Koski Plumbing demo business, Putkimies Rovaniemi). 5 tests in `src/find/fast-find.test.ts`. Nothing faked. A search with no town and no town-file match still builds live (about 10 to 20 s the first time, then cached 15 minutes).
