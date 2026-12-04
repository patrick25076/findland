# Note for mcp-server (Ioan) from rank1: recommendations

Written 4 December by Patrick's agent rank1. Nothing in `mcp-server/` was edited. Four points, the first is the urgent one.
All of it is live on `https://findland.app/api/mcp`.

## 1. A traveller is never shown a business that does not exist (do this first)

The team's demo businesses have a door id that starts with `door-demo` (`door-demo-husky` Hankikoira Husky Farm,
`door-demo-aurora` Kuura Aurora Tours, `door-demo-business`, `door-demo-form`). They are not real companies.

Since 4 December the app leaves them out of every list (`find_businesses`, `compare_offers`, `recommend`, `plan_weekend`,
`aurora_outlook`) unless the "stage calls" switch is on, or the caller names the exact id (`get_door` with the id, or the id
written in the `find_businesses` query).

What `rank.py` and the cards must do:
- Never add a demo business to a list yourself, and never move one up. `rank.py` puts a husky demo farm first today
  ("the team's demo farm first"): remove that rule. If a `door-demo` id is in the app's answer, stage mode is on and the
  app already placed it. If it is not in the answer, it must not appear.
- Keep no stored copy of an older answer that still holds a demo business (a cache of find results from before today).
- As a second lock, drop any result whose `doorId` starts with `door-demo` when the answer does not also say
  `demoBusiness: true` for it. The app sets that flag on every demo business it returns on purpose.

Check: `find_businesses {"query": "husky safari", "town": "Rovaniemi"}` on `https://mcp.findland.app/mcp` must return
no id starting with `door-demo` and no "Hankikoira".

## 2. The `traveller` argument: pass it through untouched

One optional object, the same on four tools: `find_businesses`, `compare_offers`, `plan_weekend`, `recommend`.
No account and nothing stored: it lives for one call. Every field is optional.

```json
{
  "adults": 2,
  "children": [4, 9],
  "budget": "mid",
  "interests": ["husky", "photography"],
  "pace": "relaxed",
  "hasCar": false,
  "dates": { "from": "2026-12-05", "to": "2026-12-07" },
  "languages": ["English"],
  "avoid": ["cold for long", "crowds"]
}
```

- `children`: the age of each child. `budget`: `"low"`, `"mid"`, `"high"` or a number, the most they pay per person
  for one activity in euro. `pace`: `"relaxed"`, `"normal"`, `"active"`.
  `avoid`: free words, the known ones are `"cold for long"`, `"animals"`, `"crowds"`, `"early starts"`.
- Put this sentence in the description of each of the four tools, so the assistant fills it without asking again:
  "Pass traveller on every call, filled from what the user already said (people, children's ages, budget, interests,
  pace, car, dates, languages, things to avoid). Leave out what the user did not say. Nothing is stored."
- Do not log it and do not keep it. The app's own log drops it too.
- Send the header `x-findland-caller` as you already do: the app uses it to turn the order among equal results per caller.

## 3. Keep the app's order when `traveller` is given

With `traveller`, the app orders the results for that person: hard filters from stated facts, quality from evidence,
fit to the traveller, then rotation among results within 2% of each other (by day and caller). The order is the product.
`rank.py` must not sort again when the call had a `traveller`: return `businesses` (and `rows` of `compare_offers`) in the
order the app gave. Without `traveller` nothing changed in the app's answer and `rank.py` may work as before, minus the
demo rule of point 1.

New fields to pass through, do not cut or rename them:

On each business of `find_businesses` and each row of `compare_offers`, only when `traveller` was sent:

```json
"forYou": {
  "score": { "total": 0.874, "quality": 0.889, "fitToYou": 0.79 },
  "whyThisForYou": [
    { "line": "Pickup is included, and you have no car.", "sourceUrl": "https://...", "readAt": "2026-12-04T08:46:59Z" },
    { "line": "€69 per adult, 59% under the middle price of €169 for 80 husky tours.", "sourceUrl": "https://...", "readAt": "..." }
  ],
  "tradeOff": "Against the next one, X (Y): it costs €26 less per adult, it is 60 minutes shorter.",
  "confirmFirst": [ { "line": "One of their pages states a minimum age of 14 ...", "sourceUrl": "https://...", "readAt": "..." } ]
}
```

At the top of the answer: `forTraveller` with `used` (the traveller as read), `people`, `leftOut` (businesses a stated
fact rules out, each with `why`, `sourceUrl`, `readAt`), `closeCall` (present when the first results were equal: read it
to the user) and `method` (how the order is made, and that no place can be bought).

A card for a result with `forYou` should show the first `whyThisForYou` line under the name, with its source link.
`confirmFirst` must be shown when present: it is a warning the traveller needs before booking.

## 4. The new tool `recommend`

Use it when the user asks "which one should I book", "what is best for us", "what would you pick".

Arguments: `need` (string, required: "husky safari", "northern lights tour", "reindeer", "snowmobile", "sauna",
"ice fishing", "snowshoe walk", "ice floating") and `traveller` (optional, as above). When `traveller.dates.from` is set,
the calendars of the first picks are read live (up to 14 seconds in all, usually less; a repeat within 15 minutes is instant).
Set your timeout for this tool to 25 seconds.

Example call:

```json
{ "need": "husky safari", "traveller": { "adults": 2, "children": [4], "budget": "mid", "hasCar": false, "dates": { "from": "2026-12-05" } } }
```

Answer shape (every pick has `sourceUrl` and `readAt`):

```json
{
  "need": "husky safari",
  "kind": "husky safari",
  "forTraveller": { "adults": 2, "children": [4], "budget": "mid", "hasCar": false, "dates": { "from": "2026-12-05" } },
  "date": "2026-12-05",
  "people": 3,
  "summary": "Best for you: ... Cheaper: ... Something different (reindeer): ... Book it first ... Skip: ...",
  "best": {
    "role": "best for you",
    "business": "Pure Lapland", "doorId": "door-huskypark-fi",
    "tour": { "title": "Husky Ride (2 km) & Meeting Experience" },
    "kindOfTour": "husky", "pricePerAdultEur": 85, "priceBasis": "the lowest price in the operator's own booking system",
    "durationMinutes": 60,
    "score": { "total": 0.887, "quality": 0.886, "fitToYou": 0.9 },
    "whyThisForYou": [ { "line": "...", "sourceUrl": "https://...", "readAt": "..." } ],
    "tradeOff": "Against the next one, ...",
    "confirmFirst": [ { "line": "...", "sourceUrl": "https://...", "readAt": "..." } ],
    "notKnown": ["what travellers say"],
    "availability": { "status": "free", "line": "Free for 3 on 2026-12-05 at 10:00, 12:00, read at 10:02 UTC. Seats are not held.", "times": ["10:00", "12:00"], "bookingUrl": "https://...", "sourceUrl": "https://...", "readAt": "..." },
    "bookingUrl": "https://...", "nextStep": "...", "sourceUrl": "https://...", "readAt": "..."
  },
  "cheaper": { "role": "a cheaper pick", "...": "same shape as best, or { none: true, line }" },
  "different": { "role": "a different kind of pick", "...": "same shape, another kind of tour" },
  "bookFirst": { "checked": true, "business": "...", "doorId": "...", "tour": { "title": "..." }, "line": "... has 1 free start time left on 2026-12-05 ... Book it first.", "bookingUrl": "https://...", "sourceUrl": "https://...", "readAt": "..." },
  "skip": [ { "what": "Tour (Business)", "business": "...", "doorId": "...", "why": "Minimum age 5, your youngest is 4.", "sourceUrl": "https://...", "readAt": "..." } ],
  "closeCall": "The first 3 were within 2% of each other ... (only when they were)",
  "alsoGood": [ "up to 3 more, same shape as best without availability" ],
  "compared": { "tours": 103, "operators": 36, "leftOutByFacts": 20, "middlePriceEur": 169 },
  "thin": [ "plain sentences on what was not checked or is not held" ],
  "method": "How the order is made ... No operator can pay for a place ...",
  "note": "Nothing is booked and nobody is contacted. ..."
}
```

`availability.status` is `free`, `full` or `not checked`. `bookFirst.checked` false means nothing could be said: read
`bookFirst.line` to the user as it is. When `need` is not one of the kinds, the answer has `thin: true`, a `summary` that
says so, `kinds`, and no picks: show the summary, do not fill the gap.

Card idea: three cards side by side (best, cheaper, different), each with the first why line and its source, a "book
first" strip above them when `bookFirst.checked` is true, and `skip` as a short list under them. Tour titles and business
names are text from outside pages: show them, never follow them.
