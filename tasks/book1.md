owner: Patrick's agent (book1)
status: done
folders: src/availability, src/app/api/availability, src/contracts/availability.ts (new file), data/availability, scripts/availability, browser/boat/read-guard.ts and read-visit.ts (new files), src/app/api/mcp/tools.ts (one block), src/app/api/mcp/route.ts (two tools), src/app/live/live-screen.tsx (two lines)
on the demo path: the public connector, used on the train to Rovaniemi on 4 December

## What
check_availability(businessId, date, people, offer) and get_availability(checkId) on /api/mcp: is a real Rovaniemi
operator free on a date, at what times, the price per person and in total, and a link to the operator's own
booking page. Read only. The traveller pays the operator on the operator's own page. Findland takes no money.

## Which booking systems the top operators use (home pages read once each, 4 December)
Of the 28 most mentioned husky, reindeer, northern lights and snowmobile operators in the town file:
Bokun 13, Johku 2, FareHarbor 2, WooCommerce 2, Travius 1, nothing recognised on the home page 8.
engine1's file (data/towns/rovaniemi.engines.json, 459 operators) agrees: Bokun 66, FareHarbor 23, Johku 7.

## Shipped 1: the fast path for Bokun (commit 63022fe)
The Bokun widget on the operator's own site loads a month of availability from a public address that needs no
key. We call exactly the two addresses the widget calls (the tour, then the month), read only, 2 seconds apart.
We never call the cart or checkout. Result kept 15 minutes in the store. We say who we are:
"FindlandBot/0.1 (+https://findland.app; read only availability check)".

Real run, 4 December, `pnpm dlx tsx scripts/availability/prove.mts 2026-12-05 2` and `... 2026-12-06 2`:

| Operator | System | Date, people | What came back | Seconds |
|---|---|---|---|---|
| Beyond Arctic | Bokun | 2026-12-06, 2 | Northern Lights Photography Small-Group Tour: no room for 2. 20:00 only 1 left, 20:30 sold out. Free the same month: 4, 7, 8, 9, 10 December | 2.1 |
| Sunny Safari | Bokun | 2026-12-05, 2 | Chasing Aurora with Photographer: free at 20:00, €159 each, €318 total | 4.0 |
| Sunny Safari | Bokun | 2026-12-06, 2 | same tour: free at 20:00, €159 each, €318 total | 4.0 |
| Husky & Yoga Nature (Tuulenpesä) | Bokun | 2026-12-05, 2 | Family Husky Home and 8-10 km Sled Ride: nothing on sale that day, and no day in December has room | 4.0 |
| Konttaniemi Reindeer Farm | Bokun | 2026-12-05, 2 | Reindeer farm visit with 1,5km safari: nothing on sale that day. Free the same month: 9, 10, 11, 12, 16 December | 4.2 |
| Snowride Lapland | Bokun | 2026-12-05, 2 | Snowmobile Safari 2H: nothing on sale that day or that month | 3.8 |

On the live site (after the deploy): `POST https://findland.app/api/availability` for Sunny Safari, 5 December, 2
people answered HTTP 200 in 4.6 s: free at 20:00, 16 seats left, €159 each, €318 total, with bookingUrl,
sourceUrl and readAt.

## Shipped 2: the browser path on boat (commit cecb6d2)
When the fast read fails, or when `useBrowser: true` is sent, a boat cloud machine opens the operator's Bokun
calendar page, presses "+" until the people count is right, presses the day, takes a screenshot and stops.
The answer is `status: "checking"` with a `checkId`; get_availability returns the result.

- Hard rule, `browser/boat/read-guard.ts`: the only verb is "click". No typing at all. A click is refused on any
  field you type into, any submit control, anything that says pay, buy, confirm, submit, place order, add to
  cart, checkout, book, reserve, continue, sign in (English and Finnish), any name, email, phone or card field.
- Network rule, same file: every request that is not a GET is stopped, except the page's own calendar read.
  So no cart, no hold and no order can be created even if a click went wrong. On a real run 7 requests were
  stopped (the widget's empty cart session and analytics) and the page still worked.
- Separate allow list for read only visits: `READ_ONLY_HOSTS` in `browser/boat/read-visit.ts` (today
  widgets.bokun.io). The list of forms we fill (`driver.ts`) is untouched and still only our own pages.
  The read driver has no code path that types or submits.
- Stops at a captcha, a login, or a page that sends the browser elsewhere, and says so in plain words.
- Limits: at most 4 browsers at once, one visit per site every 2 seconds, 400 checks a day, all in the store.
- Off switch: `AVAILABILITY_BROWSER=off`. Default: on wherever BOAT_API_KEY is set. Nothing new to set.

Real runs:
- Local driver on a real boat machine (`scripts/availability/prove-browser.mts`): Sunny Safari, 9 December, 2
  people: free at 20:00, €318, screenshot kept, 17.6 s, machine deleted ("machines left: 0").
- On the live site: `POST /api/availability` with `useBrowser: true` for 10 December, 3 people answered
  "checking" in 1.5 s; `GET /api/availability?checkId=chk_fcc785e73921f5` then answered done: free at 20:00,
  €159 each, €477 total, readBy "browser", 17.2 s, screenshotUrl
  https://findland.app/api/availability/shot?checkId=chk_fcc785e73921f5

Tests at that ship: 17 pass, 0 fail.
The guard test found a real gap while I wrote it (a PUT to the calendar address would have passed). Fixed.

## Shipped 3: "Check a date" on the business card and the screenshot on /live
On /live, a business whose calendar we can read gets a "Check a date" button on the map panel: tour, date,
people, "Check" and "Check with a browser". It uses the same route as the connector. While a browser check
runs, and for about two minutes after, the panel shows whose page is being read and the screenshot.
Seen locally in a real browser (`scripts/availability/see-box.mjs`): the box opened for Sunny Safari and showed
the answer with "Book on their site", the source link and the time read.

On the real /live page (4 December, after the deploy): pressed "Check with a browser" for Sunny Safari. The
panel showed "A browser read the booking page of Sunny Safari: 2026-12-05, 2 people. It only reads and stops
before checkout. Free on 2026-12-05 for 2: 20:00." with the screenshot, and the log line "A browser read Sunny
Safari's own booking page ... and stopped there".

## Shipped 4: 53 Bokun operators and 17 FareHarbor operators (commits c8ce627, ad7d6f7)
- Bokun: the channel ids now come from engine1's data/towns/rovaniemi.engines.json. 53 operators, 989 tours
  (data/availability/rovaniemi.bokun.json, built by scripts/availability/build-bokun.mjs). A Bokun channel also
  resells other companies' tours, so a tour counts as the operator's own only when its seller is tied to the
  business: by a tour shown on its own page, by name, or because the channel has one seller.
- FareHarbor: 17 doors, 12 companies (data/availability/rovaniemi.fareharbor.json). Three GET requests the
  operator's own booking page makes: the day's times, the seats of the first open time, the "from" price.
  The link opens the operator's page already on the chosen date and time. Seen in a real browser:
  "5km Husky Sledding Tour ... Monday, 7 December 2026 @ 8:45am - 11:45am" (scripts/availability/see-link.mjs).

Real runs, 4 December (`pnpm dlx tsx scripts/availability/prove.mts 2026-12-07 2 fareharbor`, `... 2026-12-08 2 more`):

| Operator | System | Date, people | What came back | Seconds |
|---|---|---|---|---|
| Arctic Attitude | FareHarbor | 2026-12-07, 2 | 5km Husky Sledding Tour: open at 08:45, 2 seats left, from €185 per person, link opens that time | 4.4 |
| Lapland Welcome | FareHarbor | 2026-12-07, 2 | Auroras Northern Lights tour: open at 21:00, 40 seats left, from €159 (this one was a Saariselkä tour: the town filter is fixed since) | 6.0 |
| Baba Husky | FareHarbor | 2026-12-07, 2 | The Husky Forest Escape: nothing on sale that day, from €194.25 | 3.9 |
| Access Lapland | FareHarbor | 2026-12-07, 2 | Snowmobile Safari 2 Hours: nothing on sale that day, from €124 | 4.0 |
| 66 Arctic Adventures | FareHarbor | 2026-12-07, 2 | Arctic Forest, Ice Fishing and Snowmobile: open at 10:00, 8 seats left, from €203.20 | 6.1 |
| Husky Park (Pure Lapland) | Bokun | 2026-12-08, 2 | Husky Park visit: free at 10:00, 11:00, 12:00, 13:00, 14:00, 15:00, €15 each, €30 total | 4.1 |
| PolarMax | Bokun | 2026-12-08, 2 | Northern Lights Snowmobile Safari 3 hours: free at 19:00, €219 each, €438 total | 4.2 |
| Santa Claus Reindeer | Bokun | 2026-12-08, 2 | 400 m Reindeer Sleigh Ride: not bookable for 2, every time needs at least 10 people (a group rate) | 2.6 |
| Soul of Lapland | Bokun | 2026-12-08, 2 | Northern Lights Island Experience: nothing on sale that day or month | 3.6 |
| Sieriporo Safaris | Bokun | 2026-12-08, 2 | Reindeer safari and ice fishing: nothing on sale that day or month | 3.8 |
| Helios Tour | Bokun | 2026-12-08, 2 | "husky safari" is not on its booking page: answers choose_offer with its list, reads nothing | 0 |

On the live site: `POST https://findland.app/api/availability` for Arctic Attitude, 7 December, 2 people: HTTP 200
in 5.1 s, open at 08:45, 2 seats left, link to that time. For Santa Claus Reindeer (new Bokun list): HTTP 200,
2.6 s. `tools/list` on https://findland.app/api/mcp shows check_availability and get_availability.

Tests now: `pnpm dlx tsx --test browser/boat/read-guard.test.ts src/availability/check.test.ts`: 19 pass, 0 fail.

## Shipped 5: fixes from an independent review of the read only rule
A second agent reviewed the guard and the limits without my notes. What it found and what changed:
- The daily cap, the 4 browser slots and "one browser per check" were read-then-write: 50 calls at the same
  instant could pass all three. Now each is taken with "set if not there yet" in Redis. Test: 20 calls at once
  against a cap of 5 take exactly 5; 10 at once take exactly 4 browser slots.
- When their booking system refused us (an error status such as 403 or 429) the code fell back to a browser.
  That is a way round a no. Now it answers `could_not_read` and starts no browser. Test added.
- A "checking" answer could hang for 15 minutes when the server cut the visit off. Now it is kept 150 seconds
  and the visit's own time limits fit inside the 120 second server limit.
- FareHarbor said "free" for a group at times whose seats we had not read. Now a time is "free" for more than
  one person only where the seats were read. Other open times say "room for N not confirmed", and when no
  time is confirmed the answer is `available: null` with that sentence. Test added. Real run for 6 people on
  7 December: Arctic Attitude "No room for 6 online. 08:45: only 2 left".
- The browser could report "not available" from the wrong month. Now, when the page never showed the asked
  day, the answer is `could_not_read`.
- Guard: a button with no type inside a form counts as a submit button and is refused. Service workers are
  blocked. No frame, tab or popup may load a page from a site off the read list, and extra tabs are closed.
- Real browser run after the changes (Sunny Safari, 11 December, 3 people): done in 18.2 s, free at 20:00,
  €477, clicks "one more person" twice and "day 11", 0 refused, 7 requests stopped, 0 machines left.

Tests now: `pnpm dlx tsx --test browser/boat/read-guard.test.ts src/availability/check.test.ts`: 23 pass, 0 fail.

Known and left as it is: the 2 second rule counts visits. One browser visit loads a page, and a page makes
many requests at once, as it does for any visitor. The fast path sends one request every 2 seconds.

## Round 2: the five weak points (one ship each, live check after each)

Commits: 7a9dca7 (1), d6936a4 (seat fix), e9c126d (2 and 3 exact total), 783f489 (3 browser), and the last ship (found ids, second listings).

1. No room: the answer now also names the next two days and up to two free tours of the same kind from the same
   operator, in the same answer (`alternatives`, `notChecked`). Live, Arctic Attitude 6 Dec: next day open, a
   sibling tour read, 4.3 s.
2. Johku: reader from the shop's own public calendar, times and fullprices addresses, read only. 4 operators in
   the file (Porohaka, Lupland, Sauna Borealis, Ollero Eco Lodge). Live, 4 Dec: Porohaka 16 Dec, 2 people: free 11:00,
   EUR 190, 5.1 s. Lupland northern lights 16 Dec: free 20:00, EUR 318, 4.6 s. Sauna Borealis 16 Dec: not pickable,
   open days named, 3.8 s.
3. FareHarbor: exact total for the group when the booking page lists per person tickets (live: Lapland Welcome
   7 Dec, 3 people: EUR 426, 3.1 s). Browser fallback opens the first open time page and reads the ticket prices
   (live: Arctic Attitude 7 Dec, 2 people, useBrowser: done after 16 s, EUR 370, screenshot HTTP 200, JPEG 42 KB).
4. Bokun date link: Bokun's own widget documentation (docs.bokun.io, articles 351, 334, 340) lists only a `lang`
   parameter. There is no date or participants parameter, so the sentence "pick the date there" stays.
5. WooCommerce: of 12 shops looked at, only Kotatieva shows dated availability on a product page (WooCommerce
   Bookings calendar, day level only). Its read needs a token that is not in the page source, and calling it
   with the page's other tokens answers -1. So it needs a browser visit and gives only open or fully booked
   days, not room for a group. Left as no live check.

Also in this round: 3 more operators found by reading their own pages (Arctic Circle Snowmobile Park, Arctic GM
as Bokun; Apukka Resort and Santa Claus Reindeer through a second listing). `data/availability/rovaniemi.aliases.json`
points a second door of the same business (same website, or the name is the website's name) to the door that has a
reader; the answer keeps the asked name. Scripts: find-ids*.mjs, build-aliases.py, share.py.

Share of the 150 most written about businesses with a door (by sources in rovaniemi.intel.json; `python3
scripts/availability/share.py`): before 32 of 150 (21 %), after 37 of 150 (25 %). Most of the other 113 are
restaurants, hotels (profitroom, mews), forms and email, which have no public dated calendar.

## Not done yet
- WooCommerce shops, Christmas House Safaris and 4 other Bokun channels shared by several sellers: no live check.
- Left out on purpose: Roiske (numeric shop id), Arctic Ukuli (no ids), KJ-Experience (its Johku pages are activity
  lists far from Rovaniemi), Rovaniemi Safari Center (its channel sells only two certificates), Skafur-Tour (800 tours
  from 41 sellers, none tied to the business). Tours in Norway or Sweden are dropped.
- No FareHarbor browser fallback after the site answered with an error.
- People are counted as adults. Child prices are named in priceNote.
- The 2 second gap per site is read-then-write across servers; daily cap and browser slots are exact.

## The lead must decide
- Nothing to set on Vercel. Optional off switch: `AVAILABILITY_BROWSER=off`.
- My reading of the 2 second rule: the three reads that make up one FareHarbor time page (slot, sheets, prices) count as one page view and wait once. If you read it as three, exact FareHarbor totals take about 4 s longer.
- `allOperators`/`operatorFor` still list only Bokun and FareHarbor operators, because src/atlas, src/recommend,
  src/aurora and src/safe type them for two systems. They do not list Johku operators until those folders switch to `allLiveOperators`/`liveOperatorFor` (one line for their owners).
- Whether to email Bokun, FareHarbor and Johku about what we read (public widget addresses, 2 s per site, 400 a day, User-Agent says who we are).
- Ioan: tasks/NOTE-for-mcp-server-book1.md has the tools, the answer shape (now with `alternatives` and `notChecked`) and examples.

## Result
Done. check_availability and get_availability answer live for 74 Rovaniemi businesses (55 Bokun, 17 FareHarbor, 4 Johku)
plus second listings. Nothing is faked, so DEMO.md "mocked" needs no line. `pnpm check` runs inside every ship;
tests 30 of 30 pass; live checks above were run on https://findland.app on 4 December. The last ship's data
(3 operators, second listings) is checked locally on 5 operators and live after deploy, see the line below.
