owner: Patrick's agent (enrich1)
status: done
folders: scripts/enrich (new), data/towns (rovaniemi.enriched.json, new file only), src/app/live (town-file.ts only, to read the new file), tasks
on the demo path: the opening picture. Grey dots from OpenStreetMap get a real profile an assistant can read.

## What
Run the Keenable door builder over the websites of the OpenStreetMap businesses in
`data/towns/rovaniemi.merged.json` (about 246 have a website). Each gets offers with prices, opening hours,
phone, email, how it takes bookings and a logo, each fact with its source page. Travel businesses first.
OpenStreetMap coordinates are kept. Claimed doors are never overwritten. Under 6 Keenable requests per second.
Shipped in batches of about 50. Hard stop 15:15.

## Proof it works
The script prints how many businesses now have offers, prices, a phone, an email, how many take bookings only
by phone, email or form against an online system, and the Keenable credits used. The map on /live shows them.

## Result
All 138 OpenStreetMap businesses with a website were read with the Keenable door builder (`scripts/enrich/run.ts`), travel first, in 3 shipped batches. 128 got a profile, 10 sites could not be read (8 unreadable, 2 timeouts after a second try). Of the 128: 96 have offers, 61 at least one price, 105 a phone, 99 an email; 23 take bookings only by phone (8), email (10) or form (5), 62 through an online system, 43 do not say. Whole town (375): 177 with offers, 111 with a price, 199 with a phone, 171 with an email, 53 buyers against 100 online. Cost: 918 Keenable credits ($3.67), at most 4 requests per second. OpenStreetMap coordinates, name and kind are kept; an OpenStreetMap phone or email wins over the website's; doors claimed in the store are skipped. The profiles are also kept in `data/towns/rovaniemi.enriched.json`: after a rerun of `pnpm town:osm`, run the script with `--apply` to put them back at no cost. Proof: the numbers above are the script's own print; https://findland.app/live loads with the bigger town. Not done: `find_businesses` still reads only `data/towns/rovaniemi.json`, so assistants do not get these 128 yet. The change is 8 lines in `src/find/fast-find.ts` (outside this task's folders, so not shipped).
