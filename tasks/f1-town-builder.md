owner: Patrick's agent (f1)
status: done
folders: src/town, scripts/town, data
on the demo path: the opening picture. "We made a whole town reachable while you watched."

## What
Build every business of one town into doors, in bulk, instead of one link at a time.
`pnpm town:build rovaniemi`: a list of about 15 kinds of business (husky safaris, reindeer farms, snowmobile
tours, northern lights tours, saunas, restaurants, guesthouses, ski rental, taxis, plumbers, electricians,
hairdressers, car repair, photographers, souvenir shops), one Keenable search per kind, own sites only
(drop resellers and directories), then the existing DoorBuilder for each site. At most 3 doors at a time and
never more than 8 Keenable requests per second in total (the team limit is 10). Each door also gets a place
on the map: geocode its address with Nominatim (1 request per second, a clear User-Agent), and if that fails
place it near the town centre.
Write the result to `data/towns/rovaniemi.json` (doors with facts, sources, logo, lat, lng, how they take
bookings) and commit it, so the map loads instantly and never depends on a live call. Also expose
`POST /api/town/build` that streams progress events (door built, name, lat, lng) for a live run on stage
with a small town.
READ FIRST: `~/hack-kit/notes/keenable-door-findings.md` (recipe, duplicate-address trap, missing values).

## Proof it works
`data/towns/rovaniemi.json` holds at least 60 doors. Print: how many have a phone, an email, offers, and how
many take bookings only by phone, email or form. A second, small town builds live in under 60 seconds.

## Result
Shipped `pnpm town:build <town>` and `POST /api/town/build` (NDJSON stream). `data/towns/rovaniemi.json` has 82 doors across 15 kinds: 73 with a phone, 65 with an email, 81 with offers, 30 booking only by phone (12), email (6) or form (12); 38 book online, 14 unknown. Live builds: Sodankylä 7 doors in 21 s locally, Kittilä 3 doors in 9 s on the live URL. Mocked or rough: only 18 of 82 dots come from a Nominatim match on the business name (the door has no street address); the other 64 sit at a fixed spot within about 1.5 km of the centre. Kind comes from the search query, so a small town can label a campsite "hairdresser". Without a Keenable key the route replays the stored town.
