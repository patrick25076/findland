# For Ioan (mcp-server): two new tools on https://findland.app/api/mcp, from book1

Both are live on https://findland.app/api/mcp and both only read. Pass them through like ask_business. Nothing
is booked, held or paid: the traveller books and pays on the operator's own page.

## check_availability

Arguments:
- `businessId` (string, required): the door id from find_businesses, e.g. `door-sunnysafari-fi`
- `date` (string, required): `YYYY-MM-DD`
- `people` (integer 1 to 30, required)
- `offer` (string, optional): the tour in the business's words, e.g. `chasing aurora with photographer`
- `useBrowser` (boolean, optional): leave it out. `true` only when the user wants to see the page: a cloud
  browser reads it and keeps a screenshot, the answer is `checking`.

Answer (structuredContent), fields you can count on:
- `status`: `done` | `choose_offer` | `checking` | `could_not_read` | `no_live_check` | `limit`
- `available`: `true`, `false`, or `null` when we could not read it. Never show "free" or "full" when it is null.
  With `status: done` and `available: null` (FareHarbor, groups): times are open online but room for the
  group is not confirmed. Show `note` and the link.
- `note`: one plain line, ready to show
- `times`: `[{ time: "20:00", free: true, seatsLeft: 6, note?: "only 1 left", bookingUrl?: "..." }]`.
  `bookingUrl` on a time opens the operator's page already on that date and time (FareHarbor operators).
- `pricePerPerson`, `total`, `currency` (Bokun operators: the exact price for that date and group)
- `priceNote`: always show it when present. For FareHarbor operators it is the only price ("From €185 per
  person on their page, taxes included"), so there is no `total`: do not make one up.
- `otherFreeDates`: other days the same month with room, when the asked day has none
- `offers`: only with `choose_offer`: `[{ name, fromPrice, duration }]`. Show them as choices, then call again with `offer`.
- `bookingUrl`: the operator's own booking page. Button text: "Book on their site". `bookingUrlOpens` says in
  plain words what the link opens and what is already filled in.
- `sourceUrl`, `readAt`, `readBy` ("booking system address" or "browser"), `fromCache`, `seconds`
- `screenshotUrl`: only when a browser read it. A JPEG, kept 6 hours.
- `checkId`: with `checking`, poll get_availability every 10 seconds (done in about 20 seconds)
- `businessName`, `system` ("Bokun" or "FareHarbor"), `offer: { id, name, duration }`

Card: the offer name, the date, each time as a chip (free ones bold and linked to their `bookingUrl` if they
have one, others greyed with their note), the price line, "Read from <system> at <readAt>" with the source
link, and the "Book on their site" button on `bookingUrl`. When `available` is null: only `note` and the button.

Example 1, Bokun (real answer from the live site, 4 December):

```json
{
  "status": "done",
  "checkId": "chk_fa1c151d5a1f0c",
  "businessId": "door-sunnysafari-fi",
  "businessName": "Sunny Safari",
  "system": "Bokun",
  "offer": { "id": "214278", "name": "Chasing Aurora with Photographer - Small Group", "duration": "4 hours" },
  "date": "2026-12-05",
  "people": 2,
  "available": true,
  "times": [{ "time": "20:00", "free": true, "seatsLeft": 16 }],
  "pricePerPerson": 159,
  "total": 318,
  "currency": "EUR",
  "priceNote": "Price for 2 x Adult (13+). rate \"Standard rate\". Other ticket types on their page: Child (3 - 12), Infant",
  "bookingUrl": "https://widgets.bokun.io/online-sales/55074cab-228d-4d58-9339-f6357ea6380b/experience/214278",
  "bookingUrlOpens": "Sunny Safari's own booking page for this tour. Pick 2026-12-05 and 2 people there, then pay Sunny Safari directly. Findland takes no money.",
  "sourceUrl": "https://widgets.bokun.io/online-sales/55074cab-228d-4d58-9339-f6357ea6380b/experience/214278",
  "readAt": "2026-12-04T08:19:53.947Z",
  "readBy": "booking system address",
  "fromCache": false,
  "seconds": 4.382,
  "note": "Free on 2026-12-05 for 2: 20:00.",
  "nextStep": "Give the traveller the times, the price and bookingUrl. Seats are not held: say when it was read."
}
```

Example 2, FareHarbor (real answer from the live site, 4 December): the link opens the chosen time.

```json
{
  "status": "done",
  "checkId": "chk_6ab330a58ba225",
  "businessId": "door-arcticattitude-com",
  "businessName": "Arctic Attitude",
  "system": "FareHarbor",
  "offer": { "id": "748241", "name": "5km Husky Sledding Tour at a Family-Run Kennel • Small Group" },
  "date": "2026-12-07",
  "people": 2,
  "available": true,
  "times": [{ "time": "08:45", "free": true, "seatsLeft": 2, "bookingUrl": "https://fareharbor.com/embeds/book/arcticattitude/items/748241/availability/-8223291/book/?full-items=yes" }],
  "currency": "EUR",
  "priceNote": "From €185 per person on their page, taxes included. The exact price for 2 depends on ticket type and group size: it shows on their page before you pay.",
  "bookingUrl": "https://fareharbor.com/embeds/book/arcticattitude/items/748241/availability/-8223291/book/?full-items=yes",
  "bookingUrlOpens": "Arctic Attitude's own booking page, already on 2026-12-07 at 08:45. Choose the tickets there and pay Arctic Attitude directly. Findland takes no money.",
  "sourceUrl": "https://fareharbor.com/embeds/book/arcticattitude/items/748241/?full-items=yes",
  "readAt": "2026-12-04T08:36:10.810Z",
  "readBy": "booking system address",
  "seconds": 4.61,
  "note": "Open on 2026-12-07: 08:45. 2 seats left at 08:45."
}
```

## get_availability

Arguments: `checkId` (string, required), from check_availability.

Answer: the same shape. `{ "error": "No check with id ..." }` when the id is unknown or older than 15 minutes.

## Which businesses answer today
70 doors: 53 that sell through Bokun and 17 through FareHarbor, taken from engine1's
data/towns/rovaniemi.engines.json. The lists are data/availability/rovaniemi.bokun.json and
rovaniemi.fareharbor.json (keys are door ids). Every other business answers `no_live_check` with its website as
`bookingUrl`. A quick way to know before calling: `GET https://findland.app/api/availability?businessId=<door id>`
answers `{ canCheck, system, offers }`.

## Update, round 2 (no new tool, the answer has more)
- `alternatives`: when the picked tour has no room, up to 4 entries `{what: "another day" | "another tour", offer, date, times, total?, bookingUrl}` from the same operator.
- `notChecked`: names of tours we did not read (time ran out). Say them to the traveller, never guess.
- FareHarbor now gives the exact group total when the page lists per person tickets; otherwise `priceNote` lists the tickets.
- Johku operators (4) answer like Bokun. About 74 businesses answer live in all.
