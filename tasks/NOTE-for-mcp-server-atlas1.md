Three new read-only tools on https://findland.app/api/mcp. Please expose them on mcp.findland.app.
Code: `src/atlas/`. Try one by hand: `pnpm dlx tsx src/atlas/try.ts get_there '{"from":"London","date":"2026-12-11","people":2}'`.
All three: `readOnlyHint: true, openWorldHint: true`. Nothing is booked, nobody is contacted.
Every fact carries its source address and `readAt`. Where nothing was checked the answer says "not checked": please keep those words on a card.

## 1. get_there

`get_there({ from: string, date?: string, dateTo?: string, returnDate?: string, people?: number })`
- `from`: a city or airport code ("London", "HEL", "Tampere"). 2 to 60 characters.
- `date`: YYYY-MM-DD, default tomorrow (the answer then carries `dateAssumed`).
- `dateTo`: optional latest day of travel, at most 7 days after `date`.
- `returnDate`: optional. Prices are then there and back.
- `people`: 1 to 9, default 1.
Takes 0.3 seconds from the memo, 4 to 7 seconds with a fresh flight search.

```
{
  to: "Rovaniemi", from, date, dateTo?, returnDate?, people, dateAssumed?,
  flights: {
    status: "ok" | "none" | "not_checked",      // not_checked: no price was fetched. Say so, never guess
    note: string,                                // says the price is a quote that can change
    options: [{                                  // at most 3
      label: "cheapest" | "fastest" | "cheapest with no change",
      priceTotalEur, pricePerPersonEur, people,
      out:  { route: "LGW to RVN", departs: "2026-12-11 18:55", arrives, durationMinutes, changes, airlines, flights },
      back?: { same fields },
      bagsIncludedForAll: string,
      bookingUrl,                                // Kiwi.com's page for this flight
      source: "Kiwi.com flight search", sourceUrl, readAt
    }]
  },
  trains: {
    note: string,                                // from Helsinki when the trip starts abroad
    there: { route, date, status: "ok"|"none"|"not_checked", note,
             rides: [{ train: "IC 23", kind: "day train"|"night train", departs, arrives, durationMinutes, changes: 0, cancelled }],
             price: "not checked: ...", bookingUrl: "https://www.vr.fi/en",
             source: "Fintraffic / digitraffic.fi", licence: "CC BY 4.0", sourceUrl, readAt },
    back?: { same }, rangeNote?
  },
  airportBus: { name, route, priceAdultEur, priceChild4to12Eur, santasExpressAdultEur, priceSource, priceReadAt, priceIsLive,
                runs, pay, runsSource, runsReadAt, duration: "not checked: ...", afterHours, bookingUrl },
  thin: string[],                                // what this answer does not know
  credits: string[]                              // show them: the rail data licence asks for the credit
}
```
Example: `get_there({ "from": "London", "date": "2026-12-11", "returnDate": "2026-12-13", "people": 2 })` answered on the live
site with cheapest 695 EUR for two (LGW to RVN, no change out), 7 direct trains from Helsinki (4 day, 3 night), bus 8 EUR.
Limits to know: 300 flight searches a day for the whole site. Past that, or after any refusal from Kiwi.com,
`flights.status` is `not_checked` with the reason in `note`. Trains and the bus still answer.

## 2. local_conditions

`local_conditions({ place?: string, days?: number, date?: string })`
- `place`: default "Rovaniemi". Same list as aurora_outlook. Another place gives `{ error }` with the list.
- `days`: 1 to 9, default 3. `date`: first day, default today.
Takes 0.3 seconds.

```
{
  place, timeZone: "Europe/Helsinki",
  weather: { source: "MET Norway ...", licence: "CC BY 4.0 and NLOD 2.0", licenceUrl, sourceUrl, readAt, forecastMadeAt, credit: "Weather data from MET Norway." },
  days: [{
    date, weekday, holiday?: "Independence Day",
    daylight: { sunrise: "10:23", sunset: "13:51", sunUp: "3 h 27 min", usableLightFrom, usableLightTo, line, basis },
    closures?: { line, checked: [{ fact, sourceUrl, readAt }] },      // only on a Sunday or a public holiday
    tempMinC, tempMaxC, feelsLikeColdestC, windMaxMs, snowOrRainMm,
    wear: string,                                                      // one line, our own rule of thumb
    step: "by the hour" | "This far ahead the forecast comes in 6 hour steps, not by the hour.",
    hours: [{ time: "14:00", tempC, feelsLikeC, windMs, snowOrRainMm, sky: "light snow" }]
    // a day past the forecast has: weather: "not checked", note
  }],
  wearBasis: string,
  holidays: { inTheseDays: [{ date, name }], next, source, licence, sourceUrl, readAt },
  usualForTheMonth?: { line, source, licence, sourceUrl, readAt },    // Rovaniemi only
  northernLights: "Not in this tool. Call aurora_outlook ..."
}
```
Example: `local_conditions({ "days": 3 })`. The credit line "Weather data from MET Norway" must stay visible: their terms ask for it.

## 3. plan_weekend

`plan_weekend({ arrival: string, departure: string, people?: number, childAges?: number[], interests?: string[], budget?: "low"|"mid"|"high", hasCar?: boolean })`
- `arrival`, `departure`: "2026-12-05" or "2026-12-05T14:30" (Finnish time). At most 7 days apart.
- `people`: 1 to 12, default 2, children included. `childAges`: e.g. `[4]`.
- `interests`: free words, most wanted first: husky, northern lights, snowmobile, reindeer, santa, sauna, ice fishing, snowshoe, museum, photography.
- `budget`: default "mid".
Takes 4 to 8 seconds the first time, under 1 second when repeated within 15 minutes.
Operators' calendars are read one every 2 seconds, so the first answer may carry lines with
`availability.status: "not checked"` and the words "not read in time". The reads go on after the answer:
the same call 20 seconds later has them. A card could offer "check again".

```
{
  notice: "A plan, not a booking. ...",          // show first
  town, arrival, departure, people, childAges?, budget, interests, assumed: string[],
  days: [{
    date, weekday, inTown: "morning, afternoon, evening, night",
    weather: { line, wear?, source?, sourceUrl?, readAt? }, daylight?, holiday?, closures?,
    lines: [{
      n, when: "10:00" | "lunch" | "morning, start time not checked",
      part: "morning"|"afternoon"|"evening"|"night"|"meal",
      type: "activity" | "sight" | "northern lights" | "food",
      what, with?, doorId?,                       // doorId works with get_door, ask_business, check_availability
      why: string,                                // why this line is in the plan
      durationMinutes?, pricePerPersonEur?, priceTotalEur?, priceBasis,
      availability: { status: "free"|"full"|"not checked", line, freeTimes?: ["10:00","13:00"], readAt? },
      bookingUrl?, bookingUrlOpens?,              // the operator's own page. The user books and pays there
      notes: string[],                            // what was not checked for this line, distances, hours as written
      alternatives?: [{ what, with, doorId, pricePerPersonEur, sourceUrl }],
      source, sourceUrl?, readAt?
    }]
  }],
  cost: { activitiesForEverybodyEur: { low, high, ofThePicksAsShown }, how, notIncluded: string[], childPrices? },
  couldNotPlace: string[], notChecked: string[], nextSteps: string[], credits: string[], builtAt
}
```
Example: `plan_weekend({ "arrival": "2026-12-05T16:00", "departure": "2026-12-06T09:00", "people": 2 })` answered on the live site with
dinner from the guide and a northern lights tour at 20:00 with room for 2 at 69.01 EUR each, read from the operator's booking system.
For a card: one block per day, each line with its `when`, `what`, price, a coloured word for `availability.status`
(free, full, not checked) and a button on `bookingUrl`. Please show `cost.how` under the total, and `credits` at the bottom:
the Wikivoyage licence (CC BY-SA 4.0) asks for the credit and the link.

## Round 2 (4 December, afternoon): new in plan_weekend

One new argument, please pass it through: `hasCar?: boolean` (true when the visitor has a car; left out means no car).

New in the answer, all optional for a card:
- On a tour line: `tickets: [{ ticket, count, eachEur }]` when the group has children and the operator's booking
  system states child tickets. `priceTotalEur` then uses them. `availability.line` now says when the calendar was
  read ("Read from the operator's booking system at 12:25 Finnish time, 8 minutes ago").
- On a sight or food line: `opening: { status: "open" | "open, times not stated" | "hours not checked", line, sources[] }`
  and often a `time` (the meal time).
- On most lines: `where: { lat, lng, basis }` and `travel: { from, straightLineKm, estimatedKm, onFootMinutes?,
  byCarMinutes, needsCarOrRide, line }`. `travel.line` is one sentence ready to show. It is an estimate, please keep
  the words "An estimate, not a route".
- Top level: `gettingAround: { how, hasCar, stepsThatNeedACarOrARide[] }`, `tourCalendars: { line, toursRead,
  oldestReadAt, newestReadAt }`, `builtInMs: { total, ... }`.

The answer is fast now (under 0.5 s on the app), so "call again in 20 seconds" is only needed when
`tourCalendars.toursRead` is 0.
