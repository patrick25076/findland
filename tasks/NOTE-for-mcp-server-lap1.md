From: lap1 (Lapland towns), for Ioan's town registry and cards. Updated after each ship.

## Town keys that are live on findland.app/api/mcp (and so on mcp.findland.app)

| key | name | municipality | businesses | note |
| --- | --- | --- | --- | --- |
| levi | Levi | Kittilä | 135 | live |

More keys are added to this table as each town ships. The full list of keys the engine knows is in
`src/lapland/towns.ts` (`LAPLAND_TOWNS`: key, name, municipality, centre, aliases). A key is live only when it is in
the table above.

## How a call works

- `find_businesses` with `town: "Levi"`, `"Kittilä"`, `"Kittila"` or `"levi"` all find the Levi file. With no `town`,
  a town named in the question ("husky safari in Levi") is used. With neither, the search is Rovaniemi only, as before.
- Every business keeps `town` as the display name ("Levi") and has `municipality` ("Kittilä") as a separate field in the
  file. Door ids are `door-<key>-<site or osm id>`, so one operator in two towns has two doors.
- `get_door` answers for these ids even when the door was never in the store.
- A town with no file yet (or no live build): find_businesses answers from nothing, no live Keenable build is started
  for a Lapland town key.
- These tools answer "This covers Rovaniemi only for now." for another town: check_availability, price_outlook,
  local_tips, recommend, plan_weekend, aurora_spot, compare_offers. They return `covered: false`, `notice` and `town`.
- Not guarded, because they work for any place or have no town input: town_signals (still Rovaniemi data for every
  caller, a known gap), get_there, find_outdoor_places, local_conditions, aurora_outlook, ask_business.

## What is in a door

name, kind, town, municipality, lat, lng, website, phone and email only as the business publishes them, bookingMethod
(from the booking-engine read, `scripts/engines/scan.ts --town <key>`), offers, facts (each with its page and the time),
hours, source. `placed: "osm"` means the pin is the real OpenStreetMap position; `placed: "near-centre"` means the
business is known but its position is not, so the pin sits near the town centre (do not show it as exact).

Data from OpenStreetMap contributors (ODbL) and the Finnish company register PRH (CC BY 4.0): show the credit on cards.
