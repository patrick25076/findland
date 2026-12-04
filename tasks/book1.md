owner: Patrick's agent (book1)
status: doing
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

Tests: `pnpm dlx tsx --test browser/boat/read-guard.test.ts src/availability/check.test.ts`: 17 pass, 0 fail.
The guard test found a real gap while I wrote it (a PUT to the calendar address would have passed). Fixed.

## Shipped 3: "Check a date" on the business card and the screenshot on /live
On /live, a business whose calendar we can read gets a "Check a date" button on the map panel: tour, date,
people, "Check" and "Check with a browser". It uses the same route as the connector. While a browser check
runs, and for about two minutes after, the panel shows whose page is being read and the screenshot.
Seen locally in a real browser (`scripts/availability/see-box.mjs`): the box opened for Sunny Safari and showed
the answer with "Book on their site", the source link and the time read.

## Not done yet
- The link does not preselect the date and people: Bokun's page has no address parameter for it that I could
  find. The answer says "Pick the date and people there". FareHarbor has addresses that open a chosen time,
  that is next.
- FareHarbor (23 operators) and Johku (7): no reader yet. They answer `no_live_check` with their website.
- The browser path knows only Bokun pages. Other systems need their own short list of clicks.
- Left out on purpose, because their Bokun channel sells several companies' tours and I could not tie one
  seller to the business: Christmas House Safaris, Northern Lights Experience, Aurora eMotion, Séjour de Rêve Laponie.
- People are counted as adults. Child prices are named in priceNote, not calculated.

## The lead must decide
- Nothing to set on Vercel. Optional off switch: `AVAILABILITY_BROWSER=off`.
- Ioan: tasks/NOTE-for-mcp-server-book1.md has both tools, the answer shape and a real example.
- The connector's intro text (instructions in src/app/api/mcp/route.ts) got one added sentence from me about
  check_availability, next to safe1's new text.

## Result
(in progress)
