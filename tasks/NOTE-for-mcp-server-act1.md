# For Ioan (mcp-server): four new tools on https://findland.app/api/mcp, from act1

Findland books for the traveller: a cloud browser fills the business's own booking page, stops on the last
page, and presses the final button only after the user says yes in the chat. Team only for now.
Pass all four through like the other tools. Every one takes `pass` (the team code, TEAM_PASSES). Without a
valid pass `book_for_me`, `confirm_booking_run` and `cancel_booking_run` answer `status: "private_testing"`
and do nothing. `get_booking_run` needs no pass: the runId is the key.

Today the only business that can be booked this way is our demo farm, `door-demo-husky`. Real sites are on
an approved list that is empty until the owner names one. Any other business answers `status: "refused"`.

## Where it stands (4 December, after your sync5)

Your sync5 already offers all four tools through the connector, each with the app's own hints. Thank you. What
this note adds is what each answer looks like and what the card needs. Please check these four points:

1. **`pass` goes through unchanged.** `book_for_me`, `confirm_booking_run` and `cancel_booking_run` take a `pass`
   argument. The connector must send it to /api/mcp exactly as the user's client gave it, and must not drop,
   rewrite or log it. Without a valid pass the answer is `status: "private_testing"` and nothing happens.
   `get_booking_run` needs no pass. Never show or store the pass in a card.
2. **A write is sent once.** `book_for_me` and `confirm_booking_run` are never retried by you. A second
   `confirm_booking_run` for the same run is harmless (the button is pressed once per run), a second
   `book_for_me` starts a second run.
3. **The yes is the user's.** The "Yes, book it" button is the user's yes and calls `confirm_booking_run` with
   the `runId` of that card. No other path may call it.
4. **The two addresses for the card are in every answer:** `watchUrl` (the page to link to or put in an iframe)
   and `screenshotUrl` (a JPEG you can reload every second). See "The picture of the live browser" below.

## The demo request (use this one in examples)

Saturday 13 February 2027, 2 adults, the husky safari at our demo farm:
`book_for_me { business: "door-demo-husky", offer: "husky safari", date: "2027-02-13", time: "14:00", people: 2,
guest: { name, phone }, pass }`. Totals in the answers: 2 x €95 = €190.

## The flow for the card

1. `book_for_me` answers at once: `status: "working"`, `runId`, `watchUrl`.
2. Poll `get_booking_run` every 5 seconds. About 15 seconds later: `status: "needs_your_yes"`.
3. Show the card with `needsYourYes` and a button "Yes, book it". The button calls `confirm_booking_run`.
4. `confirm_booking_run` answers in about 6 seconds with `status: "booked"` and `confirmation`.

## The picture of the live browser

- `watchUrl`: a page on findland.app that shows the browser (one picture a second for everyone; the real
  desktop, where one can click, only for a team member who typed the stage key at /stage), the step log, the
  yes box and the CREEM credits. Link to it from the card: "Watch the browser". It works in an iframe too.
- `screenshotUrl`: a JPEG of the browser, 1920 px wide, refreshed about once a second while the run is live.
  What the guest typed is painted over in every picture, and taken out of every text (it reads "[guest detail]").
  For a card: `<img src="{screenshotUrl}&t={counter}">` and bump the counter every second. No pass needed.
- Each step in `steps` has its own `screenshotUrl` (kept 3 days).
- `needsYourYes.screenshotUrl`: the last page as it was when the browser stopped. Show this one in the yes card.
- `confirmation.screenshotUrl`: the confirmation page.

## book_for_me

Arguments:
- `business` (string, required): the doorId from find_businesses (`door-demo-husky`), or the name
- `offer` (string, optional): the tour in the business's words. Left out: the first offer
- `date` (string, required): `YYYY-MM-DD`
- `time` (string, required): `HH:MM`, Finnish time
- `people` (integer 1 to 12, required)
- `guest` (object, required): `name` (required), `email`, `phone`, `hotel`, `notes`. When a form needs one that
  is missing, the answer is `{ error }` naming it: ask the user. Only what the user said in the
  chat. Never a card number: a detail that looks like one is refused.
- `pass` (string): the team code

Answers: the run (below) with `status: "working"`, or one of
- `{ status: "private_testing", message, nextStep }`: no valid pass. Show `message`, then use request_booking.
- `{ status: "refused", reason, bookingPage? }`: not on the approved list, no recipe, or 12 runs used today.
- `{ status: "busy", reason, retryAfterSeconds }`: another run is in progress. One at a time.
- `{ error }`: unknown business, a time in the past, a card number in a guest detail.

## get_booking_run

Arguments: `runId`.

The run, fields you can count on:
- `runId`, `status`, `nextStep` (one plain line for the assistant), `watchUrl`, `screenshotUrl`
- `business`, `demoBusiness` (true for our farm: say so), `tour`, `date`, `time`, `people`, `site`
- `steps`: `[{ atSecond: 4.2, text: "Picked Wednesday 9 December", screenshotUrl }]`. No guest detail is in a step.
- `reason`: only when it stopped: why, in plain words
- `needsYourYes`: only with status `needs_your_yes` (below)
- `confirmation`: only with status `booked` (below)
- `credit`: `{ charged, creditsLeft, note }` after a booking: 1 CREEM credit (test mode) per confirmed run

Statuses:

| status | Meaning | Card |
|---|---|---|
| `working` | the browser is filling the page | the live picture and the steps, poll every 5 s |
| `needs_your_yes` | stopped on the last page, nothing sent | the yes card with the button |
| `confirming` | the final button was pressed, reading the confirmation | spinner, poll |
| `booked` | sent, confirmation read | confirmation text, number, picture, how to cancel |
| `handed_over` | a bot check, a login, a code or a card form: we do not go on | `reason` and a "Finish in the live window" link to `watchUrl` |
| `failed` | stopped before anything was sent | `reason` |
| `cancelled` | stopped by cancel_booking_run | "Nothing was sent" |
| `expired` | no yes within 10 minutes, browser closed | "Nothing was sent", offer to start again |

`needsYourYes`:
- `whatHappensOnYes`: one sentence, show it as it is
- `business`, `tour`, `date`, `time`, `people`
- `totalOnPage` (string or null) and `ourSum` (string, when the page shows no total: "3 x €95 = €285 (our sum ...)")
- `pricesOnPage.text`, `payNow.text`: quoted from the page
- `cancellation.freeCancellationOrPayLaterFound` (boolean), `cancellation.terms` (the page's own sentences:
  show them in quotes), `cancellation.against.terms`, `cancellation.warning` (show it in a warning box when present)
- `screenshotUrl`, `pageUrl`, `expiresAt`, `secondsLeft` (the yes is good for 10 minutes: show the countdown)

`confirmation`:
- `confirmationNumber` (string or null), `noNumber` (a sentence, when there is none)
- `text` (the confirmation page, as read), `screenshotUrl`, `pageUrl`
- `howToCancel`: `{ cancelUrl (string or null), terms: [..], how }`

## confirm_booking_run

Arguments: `runId`, `pass`, `acceptNoFreeCancellation` (boolean, optional).

Call it only from the "Yes, book it" button or after the user typed yes. Never by itself.
- Answer: the run, usually already `booked` (it waits up to 45 seconds), else `confirming`: poll.
- `notConfirmed` (string) in the answer: the final button was NOT pressed, and this says why (the 10 minutes
  are over, the run is not waiting, the wallet is empty, or the page shows no free cancellation).
- When `needsYourYes.cancellation.freeCancellationOrPayLaterFound` is false: show the warning, and make the
  button say "Yes, book it without free cancellation". Only that button sends `acceptNoFreeCancellation: true`.
- Calling it twice is safe: the button is pressed once per run.

## cancel_booking_run

Arguments: `runId`, `pass`. A "Stop" button on the card while status is `working`, `needs_your_yes` or `handed_over`.
- Before a booking: closes the browser, status `cancelled`, nothing was sent.
- After a booking: cancels nothing. It returns the run with `confirmation.howToCancel` and a `nextStep` that says so.

## Example (real answers from a run on 4 December, our demo farm)

`book_for_me { business: "door-demo-husky", offer: "husky safari", date: "2027-02-13", time: "14:00", people: 2, guest: { name: "...", phone: "..." }, pass: "..." }`

```json
{ "runId": "run_6b0fedfe57a89fa787f18680", "status": "working",
  "watchUrl": "https://findland.app/live/run?id=run_6b0fedfe57a89fa787f18680",
  "screenshotUrl": "https://findland.app/api/act/shot?id=run_6b0fedfe57a89fa787f18680&name=latest",
  "business": "Hankikoira Husky Farm", "demoBusiness": true,
  "tour": "Husky safari, 2 hours",
  "date": "2027-02-13", "time": "14:00", "people": 2, "site": "findland.app", "steps": [] }
```

`get_booking_run { runId }` 15 seconds later (steps cut short):

```json
{ "runId": "run_6b0fedfe57a89fa787f18680", "status": "needs_your_yes",
  "steps": [
    { "atSecond": 2.3, "text": "Opened the booking page of Hankikoira Husky Farm", "screenshotUrl": "https://findland.app/api/act/shot?id=...&name=step-1" },
    { "atSecond": 4.2, "text": "Picked Wednesday 9 December", "screenshotUrl": "..." },
    { "atSecond": 12.2, "text": "Stopped on the last page. Nothing is sent until you say yes", "screenshotUrl": "..." } ],
  "needsYourYes": {
    "whatHappensOnYes": "The browser presses \"Send booking request\" on findland.app. That sends this request to Hankikoira Husky Farm.",
    "business": "Hankikoira Husky Farm", "tour": "Husky safari, 2 hours",
    "date": "2027-02-13", "time": "14:00", "people": 2,
    "totalOnPage": null,
    "ourSum": "2 x €95 = €190 (our sum from the price per person. The page shows no total)",
    "pricesOnPage": { "text": "Husky safari, 2 hours €95 per person ..." },
    "payNow": { "text": "Pay on arrival at the farm, by card or cash. No deposit." },
    "cancellation": { "freeCancellationOrPayLaterFound": true,
      "terms": ["Pay on arrival at the farm, by card or cash.", "No deposit.", "Free cancellation up to 24 hours before the start."],
      "against": { "terms": [] } },
    "screenshotUrl": "https://findland.app/api/act/shot?id=...&name=review",
    "pageUrl": "https://findland.app/hankikoira-husky-farm",
    "expiresAt": "2026-12-04T10:28:40.000Z", "secondsLeft": 574 } }
```

`confirm_booking_run { runId, pass }`:

```json
{ "runId": "run_6b0fedfe57a89fa787f18680", "status": "booked",
  "confirmation": {
    "confirmationNumber": null, "noNumber": "The confirmation page shows no booking number.",
    "text": "BOOKING REQUESTS\nHankikoira Husky Farm\nRequest received\nThis is what reached the farm. ...",
    "screenshotUrl": "https://findland.app/api/act/shot?id=...&name=confirmation",
    "pageUrl": "https://findland.app/hankikoira-husky-farm/received",
    "howToCancel": { "cancelUrl": null, "terms": ["Free cancellation up to 24 hours before the start."],
      "how": "The confirmation gives no cancel link. To cancel, the user contacts the business directly and names the date and the guest name." } },
  "credit": { "charged": true, "creditsLeft": 28, "note": "1 credit taken from the team's prepaid wallet in CREEM (test mode). 28 left." } }
```

## Phone and projector

`watchUrl` works on a phone (the yes box comes first, the picture is full width) and on a projector (larger type).
`https://findland.app/live/run?id=last` plays the last good run again by itself, in a loop, for the stage if a live run fails.
Add `&replay=1` to any finished run's `watchUrl` for the same loop.

## Two things to keep

- Do not log `guest` or `pass` on your side, and do not put them in a card's stored state.
- The tool descriptions tell the assistant never to call confirm_booking_run on its own. If your card has its
  own button, the button is the user's yes: that is fine.
