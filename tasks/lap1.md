owner: Patrick's agent (lap1)
status: done
folders: scripts/lapland (new), src/lapland (new), src/find, src/app/api/mcp (guards, get_door, one filter line), src/engines/engines.ts (reads the town engine files too), scripts/town/osm.ts and scripts/engines/scan.ts (a town argument), src/town/town.ts (one optional field), data/osm, data/prh, data/lapland, data/towns (new files only), tasks, README.md (Built with)
on the demo path: none. Business files for the towns outside Rovaniemi, so find_businesses and get_door answer for them.

## What
Find the businesses of Levi, Ylläs, Saariselkä and the other Lapland towns and make them findable. One file per town,
`data/towns/<key>.merged.json`, in the shape of `rovaniemi.merged.json`, plus `municipality`. Door ids are
`door-<key>-<site or osm id>`.

## How it is built (rerun with the town key)
1. `scripts/lapland/fetch-osm.ts <key>` reads the named places around the town from OpenStreetMap (Overpass) once into
   `data/osm/`. `scripts/town/osm.ts <key>` turns them into doors (chains, public places and repeats left out; a single
   private cabin with no website is left out).
2. `scripts/lapland/prh.ts <key>` reads the company register by postcode (active companies of lines 55, 56, 79, 93, taxis,
   rental, ski schools, saunas; shops only with a website) into `data/prh/`.
3. `scripts/lapland/operators.ts <key>` searches Keenable per town and activity (12 searches), keeps own websites (guides,
   resellers and public sites are skipped), and reads each with the existing door builder (Keenable fetch with a schema).
   A site is kept only when its pages mention the town or its municipality and show a phone or an email, and its own
   address is not in another town. Every fact keeps its page.
4. `scripts/engines/scan.ts --town <key>` reads each business's own site (robots.txt first, one page every 2 seconds per
   site, GET only) for its booking system.
5. `scripts/lapland/build.ts <key>` joins them (by website host or name), adds the register line ("Registered company
   since YEAR, status active. Business ID ...") and writes the town file and `data/lapland/<key>.report.json`.

## Result

### Levi (key levi, municipality Kittilä), shipped
135 businesses: 28 restaurants, 20 guesthouses, 9 hotels, 13 tour offices, 7 husky, 5 reindeer, 4 snowmobile, 3 northern
lights, 6 cafes, 6 souvenir shops, 4 pubs and others. 100 with a website, 47 with a phone, 39 with an email, 69 with a
booking method (the rest unknown), 135 with at least one sourced fact. Dropped: 56 register companies with no website,
phone or email we could source, 33 OpenStreetMap places that are not a traveller business (parking, playgrounds,
doctors...), 2 operators whose own address is elsewhere (Kallo, Hanko), plus chains and repeats in the OpenStreetMap step.
Keenable calls: 12 searches + about 108 for pages (54 sites found, 33 read into a business, 21 dropped) + 5 manual searches.

### Ylläs (key yllas, municipality Kolari), shipped
167 businesses (32 guesthouses, 24 restaurants, 20 cafes, 11 tour offices, husky and snowmobile operators). 129 with a
website, 37 with a phone, 24 with an email, 80 with a booking method, 167 with a sourced fact. Many OpenStreetMap cabins
share one website: they are one business (170 joined by host). Dropped: 43 register companies with no contact we could
source, 11 not traveller businesses. Keenable: 12 searches + about 84 for pages (43 sites, 22 kept).

### Saariselkä (key saariselka, municipality Inari), shipped
80 businesses (13 guesthouses, 12 restaurants, 9 tour offices, 6 northern lights, 4 taxis, 4 husky, 4 saunas). 68 with a
website, 39 with a phone, 27 with an email, 49 with a booking method, 80 with a sourced fact. Dropped: 23 register
companies with no contact we could source, 1 whose address is in Helsinki. Keenable: 12 searches + about 92 for pages
(46 sites, 28 kept).

### The other 16 towns, all shipped (one ship each, or two together)
Columns: businesses, with a website, with a phone, with an email, with a booking method, with a sourced fact, dropped.

| key | businesses | website | phone | email | booking | sourced fact | dropped |
| --- | --- | --- | --- | --- | --- | --- | --- |
| inari | 45 | 33 | 26 | 19 | 24 | 45 | 24 |
| ivalo | 75 | 50 | 28 | 19 | 35 | 75 | 84 |
| luosto | 29 | 24 | 17 | 15 | 18 | 29 | 17 |
| pyha | 23 | 22 | 11 | 10 | 18 | 23 | 15 |
| sodankyla | 69 | 48 | 45 | 38 | 13 | 69 | 58 |
| kemi | 108 | 51 | 23 | 13 | 20 | 108 | 92 |
| kilpisjarvi | 30 | 24 | 14 | 17 | 20 | 30 | 12 |
| kemijarvi | 40 | 18 | 8 | 7 | 11 | 40 | 36 |
| tornio | 190 | 67 | 61 | 18 | 21 | 190 | 118 |
| utsjoki | 28 | 20 | 13 | 10 | 13 | 28 | 24 |
| hetta | 28 | 20 | 14 | 8 | 12 | 28 | 19 |
| muonio | 32 | 19 | 8 | 8 | 9 | 32 | 55 |
| pello | 38 | 17 | 6 | 5 | 11 | 38 | 19 |
| ranua | 21 | 16 | 8 | 9 | 13 | 21 | 30 |
| salla | 24 | 15 | 9 | 6 | 7 | 24 | 29 |
| posio | 29 | 16 | 5 | 5 | 8 | 29 | 31 |

Dropped means: register companies with no website we could source, OpenStreetMap places that are not a traveller business,
operators whose own address is in another town, sites whose pages do not mention the town. Per town detail:
`data/lapland/<key>.report.json`. Keenable per town: 12 searches plus about two calls per site read (35 to 55 sites each).
Every town file is built by `node scripts/lapland/pipeline.mjs <key>`.

### Five live searches through https://mcp.findland.app/mcp (4 December 2026)
1. find_businesses "husky safari", town Levi: Enonvene, Scandination Travel Group, Tundra Huskies, Olo Resort, Safartica.
2. find_businesses "snowmobile safari", town Ylläs: Snow Fun Safaris (€109 per person sharing), Ylläs Experiences, North Wind Lapland, Arctic Midnight Group, Due North Safaris.
3. find_businesses "glass igloo in Saariselkä" (town only in the question): Aurora Queen Resort, Aurora Queen Glass Igloos.
4. find_businesses "ski rental", town Kittilä: HILL Ski Rent, Kelo Rental & Safaris, Levi Ski Resort Ltd, then weak matches (thin).
5. find_businesses "taxi", town Kolari: Ylläs Express Taxi, Taxi Äkäslompolo, Jounin Taksi, then two safari companies (thin).
Also: "restaurant" in Levi answers with Levi restaurants; a Rovaniemi search is unchanged (test below); price_outlook and
local_tips for a Levi question answer `covered: false` and "This covers Rovaniemi only for now."

### Engine
`fast-find.ts` reads the town file for a Lapland key; `townOf` maps Kittilä, Kolari and the other municipality names to
the resort key; a town named in the question is used when no town is given; with neither, Rovaniemi only, as before.
No live Keenable build for a Lapland town. get_door reads a Lapland door that is not in the store yet. Guarded with
"This covers Rovaniemi only for now.": check_availability, price_outlook, local_tips, recommend, plan_weekend,
aurora_spot, compare_offers. Test that five Rovaniemi queries give the same ids, order and scores as before:
`pnpm dlx tsx --test src/lapland/*.test.ts` (baseline in `src/lapland/rovaniemi-baseline.json`).

### What is thin
- Phones are on under a third of the businesses: OpenStreetMap and the sites rarely print them, and the register has none.
- The kind of a business is guessed from its name and offers: a multi-activity operator can be listed as husky when it also
  runs snowmobiles. Ranking inside a kind is by word match, so a business with no offers can lead a place search.
- Businesses found only in the register or on their site have no map position: the pin sits near the town centre
  (`placed: near-centre`).
- town_signals has no town argument and still answers with Rovaniemi data (gap, not guarded).
- Tour operators of the towns are found by search, so a small operator that does not rank is missing.
