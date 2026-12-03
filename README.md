# Findland

Any AI assistant can book a local business in Finland that only takes bookings by phone or email.
The business pays only for bookings it confirms. The guest pays the business as today.

## What a business pays

A fixed fee per confirmed booking, 3 euro for most businesses. Your first 5 bookings are free. Nothing for requests, questions or bookings you decline.

The amount is fixed per business when its owner claims it: 1, 3 or 6 euro, set from the prices on the
business's own site. It is never a share of the booking. Both demo businesses are on 3 euro.

## Live

- App, town map and owner pages: https://findland.app (map at [/live](https://findland.app/live), chat at [/chat](https://findland.app/chat))
- Connector for Claude and ChatGPT: `https://mcp.findland.app/mcp`
- Our demo businesses: https://findland.app/kuura-aurora-tours and https://findland.app/demo-business

## Connect an assistant

In Claude or ChatGPT, add a custom connector with the address `https://mcp.findland.app/mcp`.
Then ask: "Find a northern lights tour in Rovaniemi tomorrow at 21:00 and book it for 2."
The assistant finds businesses as ranked cards, sends the request to the owner, and returns a signed receipt.

## How CREEM and Keenable are used

- **CREEM**: each business has a prepaid wallet of credits, topped up through a CREEM checkout. A confirmed
  booking holds credits, and they are taken once after the cancel window. An empty wallet closes the door.
- **Keenable**: search and page fetch build each business profile from its own website, every fact with its
  source. The town of Rovaniemi is built in bulk the same way. A Monitor updates a profile when the page
  changes. Time Machine compares kept copies of a site, so a card can say what has stayed the same for months.

## What is real and what is demo

- Real: Keenable search, fetch, Monitors and Time Machine; the CREEM wallet, checkout and webhook; the booking flow; both MCP servers.
- Demo: payments run in CREEM test mode. The businesses that can be booked are ours: Kuura Aurora Tours
  (https://findland.app/kuura-aurora-tours, its page says the Findland team runs it for demonstrations) and
  Koski Plumbing and Koski Sauna Repair, both named "Findland demo business". A teammate plays the owner.
  No request is sent to a real business.
- `DEMO.md` lists every step that is still faked, under "Mocked right now".

## Before the event

Nothing. The first commit of this repo is 3 December 2026, 10:31 Finnish time. The open-source libraries we use are listed in `package.json`.

## Data sources and credits

- Places on the town map: © OpenStreetMap contributors, Open Database License (ODbL) 1.0,
  https://www.openstreetmap.org/copyright. Fetched once through the Overpass API on 3 December 2026 and saved
  in `data/osm/rovaniemi-osm-2026-12-03.json` (633 named places in Rovaniemi). `pnpm town:osm rovaniemi` turns
  the business-like ones into information-only doors. Every fact links to its OpenStreetMap element.
- The 82 richer doors in `data/towns/rovaniemi.json`: read from each business's own website with Keenable
  search and page fetch. Every fact links to the page it was read from.
- Positions of doors that are not matched to an OpenStreetMap place: Nominatim search, data © OpenStreetMap
  contributors, ODbL 1.0.
- Map background on /live: OpenFreeMap tiles, © OpenMapTiles, data © OpenStreetMap contributors.
- "Registered company since YEAR, status active" on a business card: the Finnish Patent and Registration Office
  (PRH) open data, YTJ company API v3, https://avoindata.prh.fi/opendata-ytj-api/v3, Creative Commons Attribution
  4.0 (CC BY 4.0). Looked up only by a business ID (Y-tunnus) that the business prints on its own site, never by
  name search. Each line links to the company's entry at https://tietopalvelu.ytj.fi. 11 of the 82 Rovaniemi
  doors have it (3 December 2026); rerun with `pnpm dlx tsx --env-file-if-exists=.env.local scripts/town/registered.ts rovaniemi`.
- Town numbers (residents, registered companies, hotel nights for the latest month and the share from abroad):
  [Aura](https://github.com/trotor/aura) by Futuai, the open MCP server for Finnish public data at
  https://aura.futuai.fi/mcp (code MIT, no key). Aura names the source and licence of each number, and we show
  them as given: Statistics Finland (Tilastokeskus) and PRH, CC BY 4.0. One quiet line on `/live`, JSON at
  `/api/town-facts` (`aura`). Kept in the shared store for a day. `AURA_FAKE=1` returns the numbers of 3 December 2026, marked `sample`.
- Public outdoor places (ski tracks, trails, ice rinks, bird towers, lean-to shelters, swimming spots):
  [Lipas](https://www.lipas.fi), the national register of sports and outdoor facilities (University of
  Jyväskylä), API https://api.lipas.fi/v2, CC BY 4.0. `pnpm town:lipas rovaniemi` writes
  `data/towns/rovaniemi.outdoor.json` (183 places on 3 December 2026). Information only, kind `outdoor`: not
  businesses, never claimable or bookable, kept apart from the doors. Each place links to its Lipas record.
  Assistants read them with the read-only tool `find_outdoor_places` on `/api/mcp`.

The "Tonight in Rovaniemi" strip (`/live`, `/chat`, JSON at `/api/tonight`) reads four open sources. No keys.
Each line on screen names its source and the time it was fetched. Each source is cached for 10 minutes.
When a source fails, its line is left out.

| What | Source | Licence |
|---|---|---|
| Train arrivals at Rovaniemi (station ROI) | [Digitraffic rail API](https://www.digitraffic.fi/en/railway-traffic/), Fintraffic | CC BY 4.0 |
| Cloud cover and temperature tonight | [Finnish Meteorological Institute open data](https://en.ilmatieteenlaitos.fi/open-data), Harmonie forecast | CC BY 4.0 |
| Northern lights right now (R-index, nearest station) | Finnish Meteorological Institute, [R-index file](https://space.fmi.fi/MIRACLE/RWC/data/r_index_latest_fi.json) | CC BY 4.0 |
| Northern lights forecast (planetary Kp) | [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/) | US public data |

Switch a source off with the env flag `TONIGHT_OFF` (for example `TONIGHT_OFF=trains,kp`; names: `trains`,
`sky`, `kp`, `rindex`) or for one request with `/api/tonight?off=trains`. `TONIGHT_FAKE=1` shows a fixed
sample, marked "sample", for work without a network.
