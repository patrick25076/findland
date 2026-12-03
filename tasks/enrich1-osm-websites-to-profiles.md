owner: Patrick's agent (enrich1)
status: doing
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
(filled when done)
