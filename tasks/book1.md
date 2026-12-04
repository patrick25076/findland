owner: Patrick's agent (book1)
status: doing
folders: src/availability, src/app/api/availability, src/contracts/availability.ts (new file), data/availability, scripts/availability, src/app/api/mcp/tools.ts (one block), src/app/api/mcp/route.ts (two tools), browser/boat (read only visits), src/app/live (one panel), the business page (one box)
on the demo path: the public connector, used on the train to Rovaniemi on 4 December

## What
check_availability(businessId, date, people, offer) and get_availability(checkId) on /api/mcp: is a real Rovaniemi
operator free on a date, at what times, the price per person and in total, and a link to the operator's own
booking page. Read only. The traveller pays the operator on the operator's own page. Findland takes no money.

## Which booking systems the top operators use (home pages read once each, 4 December)
Of the 28 most mentioned husky, reindeer, northern lights and snowmobile operators in the town file:
Bokun 13 (Beyond Arctic, Nordic Unique Travels, Aurora eMotion, Konttaniemi Reindeer Farm, Rovaniemi Insider,
Scandinavian Travel Group, Snowride Lapland, Soul of Lapland, Lapin Taivas, Husky & Yoga Nature, Arctic
Adventure, PolarMax, Sunny Safari), Johku 2 (Jaakkola Reindeer Farm, Lupland), FareHarbor 2 (Lapland Welcome,
Santa Claus Holiday Village), WooCommerce 2, Travius 1 (Raitola), nothing recognised on the home page 8.

## Shipped 1: the fast path for Bokun, 5 real operators
The Bokun widget on the operator's own site loads a month of availability from a public address that needs no
key. We call exactly the two addresses the widget calls (the tour, then the month), read only, 2 seconds apart.
We never call the cart or checkout. Result kept 15 minutes in the store.

Real run, 4 December, `pnpm dlx tsx scripts/availability/prove.mts 2026-12-05 2` and `... 2026-12-06 2`:

| Operator | System | Date, people | What came back | Seconds |
|---|---|---|---|---|
| Beyond Arctic | Bokun | 2026-12-06, 2 | Northern Lights Photography Small-Group Tour: no room for 2. 20:00 only 1 left, 20:30 sold out. Free the same month: 4, 7, 8, 9, 10 December | 2.1 |
| Sunny Safari | Bokun | 2026-12-05, 2 | Chasing Aurora with Photographer: free at 20:00, €159 each, €318 total | 4.0 |
| Sunny Safari | Bokun | 2026-12-06, 2 | same tour: free at 20:00, €159 each, €318 total | 4.0 |
| Husky & Yoga Nature (Tuulenpesä) | Bokun | 2026-12-05, 2 | Family Husky Home and 8-10 km Sled Ride: nothing on sale that day, and no day in December has room | 4.0 |
| Konttaniemi Reindeer Farm | Bokun | 2026-12-05, 2 | Reindeer farm visit with 1,5km safari: nothing on sale that day. Free the same month: 9, 10, 11, 12, 16 December | 4.2 |
| Snowride Lapland | Bokun | 2026-12-05, 2 | Snowmobile Safari 2H: nothing on sale that day or that month | 3.8 |

Every answer carries bookingUrl (the operator's own Bokun page for that tour), sourceUrl, readAt and one plain line.

Checks run:
- `pnpm dlx tsx --test src/availability/*.test.ts`: 9 pass, 0 fail (free, not free, cache, their system fails,
  nothing read without an offer, daily cap, tour picking, 2 seconds per site, 4 browsers).
- `pnpm check`: see the ship line below.

## Not done yet
- The link does not preselect the date and people: Bokun's page has no address parameter for it that I could find.
  The answer says so ("Pick the date and people there").
- The browser path (boat) for operators with no readable address. Status "checking" exists in the answer shape
  but nothing returns it yet.
- "Check a date" box on the business page, and the screenshot on /live.
- Johku and FareHarbor.
- Aurora eMotion is left out: its Bokun channel sells Safartica Oy's tours across Lapland and I could not tie
  the seller to the business by name.
- engine1's data/towns/rovaniemi.engines.json is not on main yet. My own list is data/availability/rovaniemi.bokun.json.

## The lead must decide
- Nothing to set on Vercel for the fast path. It needs no key.
- We identify ourselves to Bokun as "FindlandBot/0.1 (+https://findland.app; read only availability check)". No disguise.

## Result
(in progress)
