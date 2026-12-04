For Ioan, from pay1. Three small things on https://findland.app/api/mcp. All are optional fields, nothing breaks if you
do nothing. Code: `src/pay/` (gate in `src/pay/gate.ts`, listing in `src/pay/listing.ts`).
Lead's decision today: there is NO "featured" tag and no paid ranking. Do not draw one.

## 1. Optional `pass` argument on two tools

`check_availability({ businessId, date, people, offer?, useBrowser?, pass? })`
`price_outlook({ businessId?, query?, date?, pass? })`

- `pass`: string, up to 40 characters, optional. The Findland Pass code, like `FL-ABCD-2345`. Any spelling works
  (`fl abcd 2345`). Pass it through untouched. The assistant sends it on every call once the user has told it the code.
- Today the gate is off (`PASS_GATE` is not `on`): the argument is accepted and ignored, every answer is as before.

Two things I need from your server for the gate to be fair when it is switched on:
- Send the header `x-findland-caller` (any stable id per user, 6 to 80 characters of `A-Za-z0-9_.:-`). safe1 asked for
  the same header. Without it all your users share one free budget.
- Do not cut or rewrite the `message` field of the answer below.

## 2. The answer over the free limit (only when PASS_GATE=on)

Free use keeps search, profiles, `aurora_outlook` and 3 `check_availability` calls a day per user. `price_outlook` needs a
pass. Over the limit the tool does NOT run and does NOT error (`isError` false). It answers:

```
{
  passNeeded: true,
  message: string,          // plain words for the user, contains the link. Show or say it as is
  getPass: {
    name: "Findland Pass",
    price: "5 euros, one payment, valid 30 days",
    url: "https://findland.app/pass",
    gives: string[]         // 2 or 3 short lines
  },
  freeChecksPerDay: 3
}
```

Example, the 4th check of the day without a pass:

```
{ "passNeeded": true,
  "message": "The 3 free availability checks for today are used. The count starts again at midnight Finnish time. The Findland Pass costs 5 euros, one payment, valid 30 days and gives unlimited live availability checks and price history and book now or wait (price_outlook). Give the user this link: https://findland.app/pass . After paying they get a short code. They tell it to you once, and you send it as the \"pass\" argument. Search, business profiles and the northern lights outlook stay free.",
  "getPass": { "name": "Findland Pass", "price": "5 euros, one payment, valid 30 days", "url": "https://findland.app/pass", "gives": ["unlimited live availability checks", "price history and book now or wait (price_outlook)"] },
  "freeChecksPerDay": 3 }
```

Card idea: when `passNeeded` is true, draw `message` and one button "Get the pass" that opens `getPass.url`. A wrong or
ended code gives the same shape, and `message` starts with "That pass code is not known or has ended."

## 3. New read-only tool `findland_pass`

`findland_pass({ pass?: string })`. Annotations: `readOnlyHint: true`. Under 0.3 seconds.
- No `pass`: what the pass is, the price and the link.
- With `pass`: is the code good.

```
{
  valid: boolean,
  code?: "FL-ABCD-2345", validUntil?: ISO time, auroraEmail?: "on" | "off",   // only when valid
  note: string,                                                              // one plain sentence, show as is
  pass: { name, price, url, gives[], gateOn: boolean, freeNow: string, testMode?: string }
}
```

Example: `findland_pass({ pass: "FL-PCTV-JD6Q" })` (a code from a TEST payment, works while the site is in test mode)
gives `{ "valid": true, "code": "FL-PCTV-JD6Q", "validUntil": "2027-01-03T08:33:14.986Z", "auroraEmail": "off", "note": "The pass is good. Send this code as the \"pass\" argument of check_availability and price_outlook.", "pass": { ... } }`.
When `pass.testMode` is present, payments are in test mode: show that line.

## 4. `confirmedByBusiness` on a business (not "featured")

`find_businesses` (each item of `businesses`), `get_door` and `request_booking` may carry one more optional field:

```
confirmedByBusiness?: {
  label: "confirmed by the business",   // the tag to draw
  bookingLink?: string,                 // prefer this over bookingLink / bookUrl for this business
  phone?: string,
  confirmedAt: ISO time, validUntil: ISO time,
  source: string,                       // the page on findland.app where it was confirmed
  note: string                          // plain words. Says so when it came from a TEST payment
}
```

It is there only when the business itself paid for a confirmed listing (19 euros, one payment, until 30 April 2027). It
never changes the order of results. Card idea: a small tag "confirmed by the business" next to the booking link, and use
`confirmedByBusiness.bookingLink` for the "Book" button when present.
Example today: `get_door({ doorId: "door-demo-husky" })` carries it (our own demo farm, made with a test payment).
