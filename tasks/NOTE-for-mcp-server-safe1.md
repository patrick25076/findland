# Note for the mcp-server owner (Ioan): real businesses now get a booking plan, status `handoff` (4 December, safe1)

Nothing in `mcp-server/` was touched. This is what changed in the app behind you (`https://findland.app/api/mcp`)
and what your server needs so a card can show "Book on their site" instead of "Ask owner".

## What changed upstream

1. A real business (any `doorId` that does not start with `door-demo`) is never called, emailed or sent a form.
2. `get_door` and `find_businesses` now answer `canBook: false` for every real business, with
   `whyNot: "Findland does not contact <name> for you. Call request_booking to get a booking plan: ..."`,
   and a new field `bookingPlan` (below). `demoMode` and `demoNote` are gone from these answers.
3. `request_booking` for a real business answers at once with `status: "handoff"` and the full plan.
   `get_booking` with that id returns the same plan. The id looks like `plan-<letters, digits, dashes>`.
4. The team's demo businesses (`door-demo-*`, with `demoBusiness: true`) can be asked only while "Stage calls"
   is ON at `/demo-business/reset`. While it is off they answer `canBook: false`,
   `whyNot: "This is a demo business of the Findland team. It answers by phone during live demos only."`
   While it is on they work exactly as before (`sent_to_owner`, then the owner's answer).

## What your server does today with this, unchanged

Your `request_booking` reads `get_door` first and stops at `canBook !== true` with `NOT_BOOKABLE`
("FindLand can't reach this business yet. Contact them yourself for now."). So nothing breaks and nothing
false is said, but the guest does not see the plan yet.

## What to change (three small things)

1. `tools.py`, `request_booking`: when `found.data` has `bookingPlan` (a real business), do not stop at
   `canBook`. Call upstream `request_booking` and show the plan.
2. `tools.py`, `BookingReply.status`: add `"handoff"` to the `Literal`. Today an answer with `handoff` fails
   the check and becomes `OUTCOME_UNKNOWN`, which would be wrong: nothing was sent. `handoff` is final, so
   `get_booking` with `wait` must not poll on it (keep it out of `OPEN_STATES`).
3. Cards: when a business has `bookingPlan.bookingLink`, the button is "Book on their site" and opens
   `bookingLink.url`. Without a link, show `phone` or `email` from the plan. Never "Ask owner" for a real
   business. For a `handoff` booking card: the headline is the plan's `notice` in the guest's words
   ("Not booked yet. Book directly with <name>."), then `nextStep`.

## The plan fields

`bookingPlan` on `get_door` / `find_businesses` (no request yet, so no `nextStep`, `price` or `bookingId`):

| field | type | meaning |
|---|---|---|
| `status` | `"handoff"` | always |
| `contacted` | `false` | always: Findland did not contact the business |
| `summary` | string | one sentence: how the business takes bookings |
| `howTheyBook.method` | `online`, `form`, `email`, `phone`, `unknown` | from the profile |
| `howTheyBook.evidence` | string, optional | the sentence on their site that says so |
| `howTheyBook.source`, `.readAt` | url, ISO time, optional | the page that sentence was read on, and when |
| `howTheyBook.thin` | string, optional | present when the data is thin: say this sentence, do not guess |
| `bookingLink` | `{ url, what, source, readAt }`, optional | their own booking page, or the page where booking is offered (`what` says which) |
| `bookingLink.bookingEngine` | string, optional | added later on 4 December: the link now comes first from engine1's file, with the system's name, e.g. "FareHarbor" |
| `bookingEngine` | string, optional | the booking system their own site uses, when one was seen |
| `liveCheck` | boolean | true when `check_availability` can read this business's calendar. Then `nextStep` starts "Call check_availability with businessId ..." and a card can show "Check the date" before "Book on their site" |
| `phone`, `email` | `{ value, source, readAt }` or `{ value, thin }`, optional | public contact with the page it was read on |
| `website` | url, optional | |

`request_booking` and `get_booking` add:

| field | type | meaning |
|---|---|---|
| `notice` | string | starts "NOT BOOKED YET. Findland has not contacted <name>". Say it first |
| `bookingId` | string | `plan-...`, matches your `ID` pattern |
| `doorId`, `name`, `town` | string | |
| `nextStep` | string | the one thing the traveller does next |
| `price` | `{ known, items: [{ offer, price, source, readAt }], note }` | prices their site stated. `known: false` means none: never guess one |
| `availability` | string | says the date was not checked and points to `check_availability` |
| `request` | `{ what, when, partySize, guestName }` | what was asked |
| `madeAt` | ISO time | |

There is no `ownerAnswer`, no `channel`, no `sentBy` on a plan. The existing top-level `bookingLink`
`{ url, sourceUrl }` on a door is still there and now carries the plan's link.

## One example

Request to `https://findland.app/api/mcp`:

```json
{ "name": "request_booking", "arguments": { "doorId": "door-rovanieminorthernlightstours-com", "what": "Husky safari", "when": "2026-12-05T11:00", "partySize": 2, "guestName": "Anna" } }
```

Answer (read from the live site on 4 December 2026 at 10:15 Finnish time, prices cut to one):

```json
{
  "notice": "NOT BOOKED YET. Findland has not contacted Rovaniemi Northern Lights Tours: no call, no message, no form. This is a plan for booking directly with Rovaniemi Northern Lights Tours. Tell the user that, then give them the next step.",
  "bookingId": "plan-dbfe0f17-3615-48c4-a3ee-ee6667e2f6d4",
  "doorId": "door-rovanieminorthernlightstours-com",
  "name": "Rovaniemi Northern Lights Tours",
  "town": "Rovaniemi",
  "status": "handoff",
  "contacted": false,
  "summary": "Rovaniemi Northern Lights Tours takes bookings on its own website. Findland does not contact it: the traveller books directly.",
  "howTheyBook": {
    "method": "online",
    "evidence": "Book the classic Rovaniemi Northern Lights tour, small groups, hotel pickup and the best value in Lapland, from €89.",
    "source": "https://rovanieminorthernlightstours.com/northern-lights-tour-rovaniemi/",
    "readAt": "2026-12-03T11:09:43.110Z"
  },
  "bookingLink": {
    "url": "https://rovanieminorthernlightstours.com/northern-lights-tour-rovaniemi/",
    "what": "the page on their site where booking online is offered",
    "source": "https://rovanieminorthernlightstours.com/northern-lights-tour-rovaniemi/",
    "readAt": "2026-12-03T11:09:43.110Z"
  },
  "phone": { "value": "+358 465 630 404", "source": "https://rovanieminorthernlightstours.com/", "readAt": "2026-12-03T11:09:43.110Z" },
  "website": "https://rovanieminorthernlightstours.com",
  "nextStep": "Open https://rovanieminorthernlightstours.com/northern-lights-tour-rovaniemi/ and book \"Husky safari\" for 2 on 2026-12-05 there. Nothing is reserved until the traveller finishes it with the business.",
  "price": {
    "known": true,
    "items": [
      { "offer": "5 km Husky Safari & Kennel Visit", "price": "€200 per adult · €180 per child (4–11)", "source": "https://rovanieminorthernlightstours.com/husky-safari-rovaniemi/", "readAt": "2026-12-03T11:09:43.110Z" }
    ],
    "note": "Prices as their own pages stated them when read (see readAt). The price on their page today is the one that counts."
  },
  "availability": "Free places on that date were not checked for this plan. If this connector lists a tool called check_availability, call it with this doorId and the date before you send the traveller to book. If it does not, tell the traveller that the free places are not known yet.",
  "request": { "what": "Husky safari", "when": "2026-12-05T11:00", "partySize": 2, "guestName": "Anna" },
  "madeAt": "2026-12-04T08:15:35.000Z"
}
```

## Your texts that still promise a call

Please read these as a stranger's assistant would. They are yours to change:

- `tools.py` `request_booking` description: "status sent_to_owner ... until the owner answers".
- `tools.py` `get_booking` description: "the owner's answer ... keep calling until the status is final".
- `server.py` `INSTRUCTIONS`: "then call get_booking with wait true ... until the owner answers".
- `contracts.py` `NOT_BOOKABLE`: "FindLand can't reach this business yet" reads as a fault. With a plan it is
  not a refusal at all.

The words upstream now use: "Nothing is sent to the business. Findland does not phone, write to or fill forms
of real businesses, and nothing is reserved. The user books directly with the business."

## Limits upstream, and one header I would like from you

`/api/mcp` now counts per caller: 30 tool calls a minute and 10 `request_booking` a day. The caller is a hash
of the IP and the User-Agent. All your users arrive from one address, so your server (User-Agent starting
`findland-mcp/`) gets a shared budget instead: 600 calls a minute and 300 `request_booking` a day in total.

To count your users one by one, send this header on each upstream call:

- `x-findland-caller: <id>`: 6 to 80 characters from `A-Za-z0-9_.:-`. A hash of the caller you already have
  in `caller_of(ctx)` plus the client label. Never the raw IP.

With it, each of your users gets the 30 a minute and 10 a day, and the shared budget stays as a ceiling.

When a limit is hit the answer is `isError: true` with
`{ "error": "Too many requests: this connector takes 30 tool calls a minute from one user. Wait a minute, then call again. ...", "limited": true, "retryAfterSeconds": 42 }`
or `"Daily limit reached: this connector gives 10 booking plans a day to one user ..."`. Map both to your
`RATE_LIMITED`, with `retryAfterSeconds` as the wait.

Two more refusals with `isError: true` and an `error` sentence meant for the guest: a text argument that is
too long (`The text in "query" is too long: at most 300 characters ...`) and a time in the past
(`The time in "when" (2026-12-01T11:00) is in the past. It is now 2026-12-04T10:16 in Finland ...`).
