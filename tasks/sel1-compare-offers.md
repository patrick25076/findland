owner: Patrick's agent (sel2)
status: done
folders: src/compare, scripts/compare, data/compare, src/contracts (new file compare.ts), src/app/api/mcp, src/app/api/compare, src/app/live, tasks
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
Shipped 3 December, all real, nothing faked.

- Build: `scripts/compare/build.ts` runs one Keenable SELECT query per kind (WEB_FETCH over the pages of the doors in
  `data/towns/rovaniemi.json`, WEB_SEARCH with 7 queries for the ones we miss, SEM_EXTRACT_ALL with evidence per field),
  reads the rows back from the result set, keeps one row per business (its cheapest offer with an adult price) and
  writes the table to the shared store (`compare:rovaniemi:<kind>`) and a copy to `data/compare/`. A table younger
  than one hour is kept unless `--force`. `--dry` stores nothing. Nothing runs it on a timer: run it by hand.
- Tables built at 14:53 to 14:58: husky safari 16 businesses (13 with a price, 9 our doors) in 104 s, result set
  rc8f8d91387b. Northern lights tour 16 (11, 7) in 111 s, rc6d1a0faced. Reindeer farm 15 (11, 8) in 98 s,
  r83423d6bfcf. Sauna 13 (5, 7) in 102 s, r1f7c7ed6c8b.
- Checked by hand against the page (curl, read the text): Raitola 1 h Husky Safari 170 euro per adult and "~1,5 h";
  Wild About Lapland Guaranteed Northern Lights Wilderness Tour 155 euro per adult; Wild Nordic Visit a Local
  Reindeer Farm 89 euro and 1,5 hours. All three match.
- `compare_offers(kind, town)` on https://findland.app/api/mcp: 0.20 to 0.71 s on a warm instance (13 of 16 timed
  calls). The first call after a deploy or a quiet minute took 1.1 to 1.5 s (3 calls).
- /live: a "Compare" line on the map for the kind the business in focus sells (northern lights when it sells none
  of the four). Press it for the table. `GET /api/compare?kind=` returns the same answer.
- Keenable cost: the balance fell 2.63 USD during one table build (101 s). With nothing of ours running it fell
  0.95 USD in 100 s (other agents on the same key). So one table costs about 1.7 USD, far above the 0.10 USD in
  the kit notes. Eleven extraction queries were run for this task: about 20 USD.

Known limits:
- Extraction does not fact-check its sources. The tool and the page say so. Group size is the weakest column.
- A row is kept only when the page is on the business's own site (a word of its name in the host) or on one of
  our doors. Resellers and guide pages are dropped.
- Saunas: a price for a whole group is left out on purpose (the column is price per adult), so 8 of 13 show no price.
- The business name is the door's name in the town file, which is sometimes the name of one offer.
