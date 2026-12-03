owner: Patrick's agent (osm1)
status: doing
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
(filled when done)
