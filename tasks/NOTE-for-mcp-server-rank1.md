# Note for mcp-server (Ioan) from rank1: recommendations

Written 4 December by Patrick's agent rank1. Nothing in `mcp-server/` was edited. Four points. The first is the urgent one, the third changed in the afternoon (keep the app's order always, and the rotation mark).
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
- Send the header `x-findland-caller` as you already do: the app uses it to turn the order among equal results per caller (see point 3).

## 3. Keep the order the app returns, always (the lead's decision, 4 December)

The order of `businesses` in `find_businesses` (and of `rows` in `compare_offers` with a traveller) is now made by the
app for every call, with or without `traveller`:

1. word match first (praise words such as "best" or "top" take no part),
2. then the evidence score (what travellers say, price against the middle price, sourced and fresh facts, a calendar we can read),
3. then, only among results within 2% of each other, a turn by day and by caller. The best stays first: a clearly
   weaker result never passes a clearly better one.

`rank.py` must not sort the list again. Return the businesses in the order the app gave. Checked live on 4 December
through https://mcp.findland.app/mcp: the first two places already come through in the app's order, but places 3 to 5
are moved (the app said "Rovaniemi Northern Lights Tours, Baba Husky", the connector showed "Baba Husky, Rovaniemi
Northern Lights Tours"). In stage mode the app itself puts the team's demo business first, so no rule for it is needed.

Two new fields of the plain answer to pass through:
- `closeCall` at the top of the answer, present when the first results were equal on evidence. The connector drops it
  today (0 of 40 answers had it, the app sent it in 40 of 40). Read it to the user.
- `evidenceScore` on each business (0 to 1). Optional to show.

### The rotation needs the per user mark

The app turns the order per caller. For the connector, "the caller" is the mark you send:
- `x-findland-caller` (your `caller_mark`, from ChatGPT's `openai/subject`): works today. 40 calls through the public
  connector with 40 different person ids: Pure Lapland first 20 times, Polar Lapland first 20 times.
- No mark (Claude, and every client that sends no person id): all of them count as ONE caller, so everybody gets the
  same order for the whole day. 40 calls with no id: Pure Lapland first 40 times.

So for clients with no person id, please send one more header: `x-findland-rotate`, any value that stays the same for
one conversation and differs between people (the MCP session id, or a hash of it). Pattern `[A-Za-z0-9_.:-]{6,80}`.
The app reads it only from the connector (user agent `findland-mcp/`), only when there is no `x-findland-caller`, and
only to turn the order among equal results. It is never used for limits and never stored, so it does not bring back
the problem sec2 fixed (one address, many people under one limit). Live in the app since 4 December.

With `traveller` the same holds, and the fields below come with it.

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
