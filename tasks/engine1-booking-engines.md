owner: Patrick's agent (engine1)
status: done
folders: scripts/engines (new), data/towns (rovaniemi.engines.json, new file only), src/engines (new), src/app/api/mcp/tools.ts (one small block in doorView), src/app/(owner)/claim/[doorId]/page.tsx (one line under the name), tasks
on the demo path: find and book. The assistant says which booking system an operator uses and hands over the exact address where a guest books.

## What
For every tour and activity operator and every place to stay or eat in Rovaniemi: which booking system its own
website uses and the exact address where a guest books. Read only, one page every 2 seconds per site.
Output `data/towns/rovaniemi.engines.json` keyed by door id. `get_door` and `find_businesses` gain `bookingEngine`
and `bookUrl`. The business page shows "Books through <system>" with the link.

## Proof it works
`data/towns/rovaniemi.engines.json` exists, the table below is filled, and `get_door` on https://findland.app
returns `bookingEngine` and `bookUrl` for an operator with a known system.

## Result

### What shipped
1. `scripts/engines/scan.ts` and `fingerprints.ts`: reads robots.txt, the home page and up to 4 more pages of
   each operator's own site (booking page, shop, one product, contact) and looks in the page source for the
   marks of 80 booking systems. It names itself (`FindlandBot/1.0 (+https://findland.app; reads public pages
   only...)`), waits 2.1 seconds between pages of one site, obeys robots.txt, and only sends GET.
   `scripts/engines/keenable-pass.ts` reads the sites with nothing found a second time through Keenable fetch
   (text plus links).
2. `data/towns/rovaniemi.engines.json`: 459 operators (every travel, stay and eat business in the town files
   that has a website: 442 sites, 1060 pages read on 4 December 2026). Under `doors`, keyed by door id:
   `engine`, `engineName`, `bookUrl`, `ids`, `evidence` (the piece of page source), `sourceUrl`, `readAt`,
   `pagesRead`, `also` (other systems seen), `note` (said when the answer is thin).
3. `get_door` and `find_businesses` answers carry `bookingEngine`, `bookUrl` and `bookingEngineDetail`
   (`src/engines/engines.ts`, one block in `doorView`). Old fields are unchanged.
4. The business page `/claim/<doorId>` shows "Books through <system>: <link> (read from their site on <date>)".
5. `tasks/NOTE-for-mcp-server-engine1.md` for Ioan.

### Operators per booking system (459 read)

| system | operators |
| --- | --- |
| enquiry form (no system seen) | 73 |
| Bokun | 66 |
| email only | 62 |
| not found (site read, nothing seen) | 49 |
| not read (site down, refused us, or robots.txt says no) | 40 |
| own web shop (WooCommerce) | 33 |
| FareHarbor | 23 |
| Profitroom (hotels) | 15 |
| GetYourGuide link only | 13 |
| Wix Bookings | 12 |
| phone only | 9 |
| Johku | 7 |
| own web shop (Shopify) | 7 |
| Moder | 6 |
| Mews | 6 |
| DinnerBooking | 5 |
| TableOnline | 4 |
| Booking.com link only | 3 |
| own booking calendar (WordPress plugin) | 3 |
| Lodgify, Smoobu, Nettihotelli, Airbnb, Lippu.fi | 2 each |
| Tripadvisor, Viator, Cloudbeds, Hotellinx, Raflaamo, Varaaheti, Lomarengas, Holvi shop, HotelRunner, BookVisit, Beds24, Calendly, Sirvoy | 1 each |

226 of 459 have a real system or shop. 299 have an https address to book at. With a system, by kind: husky
15 of 29, reindeer 12 of 17, northern lights 18 of 34, snowmobile 16 of 24, attraction 14 of 23, ice fishing 3
of 8, sauna 11 of 28, restaurant 22 of 53, tour guide 26 of 54, hotel 8 of 12, igloo 7 of 10.

Not seen at all in Rovaniemi: Rezdy, TrekkSoft, Checkfront, Regiondo, Peek, Xola, Bookeo, a Visit Rovaniemi shop.

Ids in the file: Bokun channel uuid for 57 of 66 and activity ids for 35. FareHarbor shortname for 17 of 23 and
item ids for 4. Johku shop address for 5 of 7.

### Top three systems: does the widget load availability from a public address with no key?
Seen by opening the widget's own public page in a browser and reading the list of requests the widget made.
Nothing was typed or clicked, and I called none of these addresses myself.

| system | address the widget called for availability | key or login |
| --- | --- | --- |
| Bokun | `POST https://widgets.bokun.io/widgets/<channelUuid>/activity/<activityId>/<year>/<month>?currency=EUR&sessionId=<uuid the widget makes up>&lang=en_GB` (one month). Also `GET .../widgets/<channelUuid>/activity/<activityId>?availabilityRequired=1&currency=EUR&sessionId=...&lang=en_GB` and `GET .../activity/<activityId>/options?...`. Seen on `https://widgets.bokun.io/online-sales/05c75c5d-031d-4c35-9577-3fc9b5360573/experience-calendar/36152` (Beyond Arctic). | None seen. All answered 200. The page also posts to `.../shoppingCart` by itself when it opens: book1 should call only the calendar address, never that one. |
| FareHarbor | `GET https://fareharbor.com/api/embed/<shortname>/bookability/v1/?start_date=2026-12-1&end_date=2026-12-31&item_pks=<itemId>&allow_unlisted_items=yes&cart_uuid=<uuid the widget makes up>`, `GET .../api/embed/<shortname>/next-bookable-availability/v1/?date=2026-12-4&item_pks=<itemId>&allow_unlisted_items=yes`, prices `GET .../api/embed/<shortname>/price-preview/per-day/v2/?start_date=...&end_date=...&item_pks=<itemId>&allow_unlisted_items=yes`, the item list `GET https://fareharbor.com/api/v1/companies/<shortname>/flow-nodes/default/`. Seen on `https://fareharbor.com/embeds/book/snowmanworld/items/479749/calendar/2026/12/` (Snowman World). | None seen. All answered 200. |
| Johku | `GET https://<shop>.johku.com/api/<shop>/products/<productId>/availabledates/<YYYY-MM-DD>.json?field=hourlyfrom&count=2&resource_count=1&mode=hours&required_resources&extra=0`. Seen on `https://lupland.johku.com/en_US/winter-and-spring-activities/snowmobile-safari-1h` (Lupland, product 9). | None seen. Answered 200. The product id is not in our file yet: it is in the product page. |

The answer bodies were not opened, so the field names inside are for book1 to read.

### Checks I ran
- `pnpm check`: green in each ship (typecheck and build).
- The scanner for real: 459 operators, counts above printed by the script.
- Live, after the first deploy: `get_door {"doorId":"door-beyondarctic-com"}` on https://findland.app/api/mcp
  returned `"bookingEngine":"Bokun"`, `"bookUrl":"https://widgets.bokun.io/online-sales/05c75c5d-.../experience-calendar/36152"`,
  `bookingEngineDetail.source "https://beyondarctic.com/"`.
- Live, after the second deploy (08:17 UTC): `get_door` for `door-babahusky-com` gave FareHarbor,
  `https://fareharbor.com/embeds/book/babahusky/?full-items=yes`, `ids.shortname "babahusky"`. For
  `door-reindeerfarmrovaniemi-fi` it gave Johku, `https://porohaka.johku.com/en_US`. `find_businesses
  "reindeer farm"` gave 5 businesses, all 5 with `bookingEngine` and `bookUrl` (3 Bokun, 1 WooCommerce, 1 Johku).
- The business page on the live site, looked at in a screenshot: https://findland.app/claim/door-babahusky-com
  shows "Books through FareHarbor: fareharbor.com/embeds/book/babahusky/?full-items=yes (read from their site on
  2026-12-04)".
- By eye: the rows of FareHarbor, Johku, Profitroom, Wix, Shopify, Calendly and Lippu.fi against their evidence.
  Fixed after that: vendor home pages, font and upload hosts and privacy pages are no longer given as the
  booking address.

### Not done, and where the data is thin
- 40 sites not read: 10 addresses do not exist any more, 9 refused or limited us (403, 429, 509), 5 gave 404,
  8 have a broken certificate, 2 say no in robots.txt, the rest timed out. No tricks were used to get past.
- 49 read with nothing seen. The Keenable pass looked at these 89 again and found 1.
- "enquiry form", "email only" and "phone only" mean no system was seen on up to 5 pages. A widget on a page we
  did not open would be missed. The `note` field says so and the tools pass it on.
- 13 restaurants and bars inside a hotel site show the hotel's room system. The note says no table booking of
  its own was seen.
- Wix Bookings rows: the app is installed, the exact booking page was not always seen. The note says so.
- 143 businesses in these kinds have no website in our data, so there was nothing to read.
- Johku product ids and FareHarbor item ids for every product (only what the pages we opened show).
- The line is on `/claim/<doorId>`. The stage screen `/live` was left alone.

### For the lead to decide
- Is `/claim/<doorId>` the right page for "Books through", or should the card on `/live` say it too?
- book1 can read Bokun (57 operators with a channel id) and FareHarbor (17) calendars from the public
  addresses above. They need no key, but they are the vendors' own widget addresses, not a documented API.
  Decide if we call them directly or only through a browser on the operator's page.
- No new environment variable.
