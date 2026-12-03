owner: Patrick's agent (osm1)
status: done
folders: scripts/town, data/osm, data/towns (new file only), src/town/town.ts (new optional values only), src/app/live (town-file.ts and town-map.tsx only), README.md (Data sources)
on the demo path: the opening picture. The town map goes from 82 dots to several hundred.

## What
`pnpm town:osm rovaniemi` reads the saved OpenStreetMap file in `data/osm/` (633 named places, fetched once,
never a live Overpass call) and turns the business-like places into information-only doors in the town file's
shape. Each fact (name, kind, lat, lng, website, phone, hours) has the OpenStreetMap element address as its
source. Chains and public offices are left out. The result is merged with the 82 Keenable doors by website
host or by name within 150 metres: the Keenable door wins and gets the exact OpenStreetMap coordinates.
The merged town is written to `data/towns/rovaniemi.merged.json`. `data/towns/rovaniemi.json` is not changed,
so `find_businesses`, the booking flow, the wallet and the MCP tools stay as they are.
The /live map and its headline number read the merged file. The map shows "© OpenStreetMap contributors".

## Proof it works
The script prints the merged count and how many doors came from each source. Three spot checks by hand
against openstreetmap.org. A screenshot of https://findland.app/live with the bigger town.

## Result
Shipped `pnpm town:osm rovaniemi` and `data/towns/rovaniemi.merged.json`. /live and its headline read the merged
file; the map shows "© OpenStreetMap contributors". Ran: `pnpm check` green (in both ships), the script, /live
locally and on https://findland.app/live. Screenshot: `docs/live/osm1-bigger-town.png`.

Counts: merged town 375 doors = 70 Keenable only + 12 Keenable with the exact OpenStreetMap position + 293
OpenStreetMap only (138 with a website, 59 with a phone, 84 with opening hours). Of the 633 saved places, 280
were left out as chains, public offices or not a business, and 48 as repeats of the same business (cabins of
one resort). The 12 matches: 9 by website host, 3 by name. The live headline says 396 because /live also
counts doors that sit in the shared store and not in the town file (21 at 14:07), as it did before.

Spot checks by hand:
1. Nook Lounge (OpenStreetMap only, node 282473914): pub, 66.5026011, 25.7322349, +358 40 0102220,
   santashotels.fi/nook-lounge, hours "Mo-Th 16:00-22:00; Fr-Sa 16:00-02:00; Su 16:00-22:00". All 7 facts equal
   the saved file and link to the node.
2. Roka (Keenable, matched by website host to node 6251671490 "Restaurant Roka"): keeps its 18 facts and 12
   offers, gets lat and lng facts from OpenStreetMap, 66.5016637, 25.7255159. openstreetmap.org shows the
   same node, name and position today.
3. Husky Point (Keenable, matched by name to node 4494296290 "Huskypoint Oy"): moved from a made-up spot near
   the centre (66.4957, 25.7461) to the real farm 15 km out (66.6259347, 25.5324684). Same on openstreetmap.org.
Also checked: no Hesburger, K-Market, K-Supermarket, S-market, Lidl, R-kioski, Alko, Prisma, Scandic or Sokos
in the merged file.

Rough or missing:
- The 293 OpenStreetMap doors are on the map only. `find_businesses` still reads `data/towns/rovaniemi.json`
  (82 doors), so an assistant cannot find them yet. The headline counts them. Listed in DEMO.md under mocked.
- A Keenable door placed near the centre has no real position, so for those the name match skips the 150 m
  test (exact name is enough). Doors with a real position use 150 m.
- Two host matches join a Keenable door to a sister place of the same company: StayLapland sits on Postmaster
  Hotel, "Snow sauna and outdoor jacuzzi" on Log Restaurant Lumikartano (Arctic SnowHotel).
- One known double: Keenable "LAURI" and OpenStreetMap "LAURI Handicrafts & Guesthouse" (different name, 2.4 km
  apart, no website on the map).
- The chain list is written by hand in `scripts/town/osm.ts`. Lapland Hotels is treated as a chain.
- Extra fix in `src/app/live/town-map.tsx`: the map now refits when the "Tonight" strip changes its height
  (the town centre was cut off on the live address).
