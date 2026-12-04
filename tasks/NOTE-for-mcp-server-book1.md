# For Ioan (mcp-server): two new tools on https://findland.app/api/mcp, from book1

Both are read only. Pass them through like ask_business. Nothing is booked, held or paid: the traveller books on
the operator's own page.

## check_availability

Arguments:
- `businessId` (string, required): the door id from find_businesses, e.g. `door-sunnysafari-fi`
- `date` (string, required): `YYYY-MM-DD`
- `people` (integer 1 to 30, required)
- `offer` (string, optional): the tour in the business's words, e.g. `chasing aurora with photographer`

Answer (structuredContent), fields you can count on:
- `status`: `done` | `choose_offer` | `checking` | `could_not_read` | `no_live_check` | `limit`
- `available`: `true`, `false`, or `null` when we could not read it. Never show "free" or "full" when it is null.
- `note`: one plain line, ready to show
- `times`: `[{ time: "20:00", free: true, seatsLeft: 6, note?: "only 1 left" }]`
- `pricePerPerson`, `total`, `currency`, `priceNote`
- `otherFreeDates`: other days the same month with room, when the asked day has none
- `offers`: only with `choose_offer`: `[{ name, fromPrice, duration }]`. Show them as choices, then call again with `offer`.
- `bookingUrl`: the operator's own booking page. Button text: "Book on their site". `bookingUrlOpens` says in plain words what the link opens.
- `sourceUrl`, `readAt`, `readBy`, `fromCache`, `screenshotUrl` (only when a browser read it), `seconds`
- `checkId`: with `checking`, poll get_availability every 10 seconds
- `businessName`, `system` (e.g. "Bokun"), `offer: { id, name, duration }`

Card: the offer name, the date, each time as a chip (free ones bold, others greyed with their note), "€159 each,
€318 for 2", "Read from <system> at <readAt>" with the source link, and the "Book on their site" button on
`bookingUrl`. When `available` is null: only `note` and the button.

Example (real answer, 4 December):

```json
{
  "status": "done",
  "checkId": "chk_5f0c1d2a9b3e47",
  "businessId": "door-sunnysafari-fi",
  "businessName": "Sunny Safari",
  "system": "Bokun",
  "offer": { "id": "214278", "name": "Chasing Aurora with Photographer - Small Group", "duration": "4 hours" },
  "date": "2026-12-05",
  "people": 2,
  "available": true,
  "times": [{ "time": "20:00", "free": true, "seatsLeft": 8 }],
  "pricePerPerson": 159,
  "total": 318,
  "currency": "EUR",
  "bookingUrl": "https://widgets.bokun.io/online-sales/55074cab-228d-4d58-9339-f6357ea6380b/experience/214278",
  "bookingUrlOpens": "Sunny Safari's own booking page for this tour. Pick 2026-12-05 and 2 people there, then pay Sunny Safari directly. Findland takes no money.",
  "sourceUrl": "https://widgets.bokun.io/online-sales/55074cab-228d-4d58-9339-f6357ea6380b/experience/214278",
  "readAt": "2026-12-04T10:41:07.000Z",
  "readBy": "booking system address",
  "fromCache": false,
  "seconds": 4.0,
  "note": "Free on 2026-12-05 for 2: 20:00.",
  "nextStep": "Give the traveller the times, the price and bookingUrl. Seats are not held: say when it was read."
}
```

## get_availability

Arguments: `checkId` (string, required), from check_availability.

Answer: the same shape. `{ "error": "No check with id ..." }` when the id is unknown or older than 15 minutes.

## Which businesses answer today
Bokun operators: door-beyondarctic-com, door-sunnysafari-fi, door-yoganature-fi, door-porofarmi-fi,
door-snowride-lapland-com. Every other business answers `no_live_check` with its website as `bookingUrl`. More
are added through the day. The list is in the task file tasks/book1.md.
