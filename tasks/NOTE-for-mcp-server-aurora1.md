New read-only tool on https://findland.app/api/mcp: `aurora_outlook`. Please expose it on mcp.findland.app and draw a card.
It answers "will I see the northern lights" for the next nights, with the numbers and the source of each one.
Code: `src/aurora/` (tool in `src/aurora/tool.ts`). Page with the same answer: https://findland.app/aurora

## Name and arguments

`aurora_outlook({ place?: string, nights?: number, people?: number })`
- `place`: default "Rovaniemi". Known: Rovaniemi, Sodankylä, Levi, Ylläs, Luosto, Saariselkä, Inari, Kilpisjärvi, Kemi, Kuusamo.
  Any other place gives `{ error }` with the list. Tours and dark spots exist only for Rovaniemi.
- `nights`: 1 to 7, default 3. Past the third night the night has `rough: true`.
- `people`: 1 to 30, default 2. Used only for the check of free places on aurora tours tonight and tomorrow.
Annotations: `readOnlyHint: true, openWorldHint: true`. Takes about 0.5 seconds. Once an hour the first call also reads the
operators' calendars: it waits at most 6 seconds, then answers with `placesTonightAndTomorrow.status: "reading"`.

## Result (structuredContent)

```
{
  place, lat, lng, asOf, timezone: "Europe/Helsinki",
  summary: string,                 // one line for tonight, show as is
  now: {                           // what is happening right now, not a forecast
    darkNow: boolean, sunDegrees,
    nowcast?: { percentOverhead, bestToNorth?: { percent, km }, observedAt, forecastFor, source, sourceUrl, licence, readAt },
    magnetic?: { stations: [{ station, km, measuredAt, r, lower, upper, level: "low"|"medium"|"high", words }], source, sourceUrl, licence, readAt },
    line: string
  },
  nights: [{
    night: "2026-12-04", label: "tonight, Friday 4 December",
    rough: boolean, roughNote?: string,        // rough: only one Kp number per day exists. Say so
    chance: "very good"|"good"|"fair"|"low"|"very low"|"none"|"unknown",
    chanceLine: string,                        // the chance with the numbers behind it
    numbers: { kp?, kpNeededOverhead, cloudPercent?, moonLitPercent },
    activity?: string,
    bestHours: { from: "23:00", to: "02:00", fromIso, toIso, timezone },
    cloud?: { inBestHours: { meanPercent, minPercent, maxPercent, words }, allDarkHours, source, sourceUrl, licence, readAt },
    darkness: { darkFrom, darkTo, darkHours, rule, moon: { litPercent, phase, rises[], sets[], line, upInBestHours }, source },
    advice: string,                            // the one honest sentence. The card's main line
    kpSource?: { source, sourceUrl, licence, readAt }
  }],
  threshold: { magneticLatitude, kpForOverhead, line, local, sources: [{ about, url, publisher, readAt }] },
  tours: {
    placesTonightAndTomorrow?: {               // live, from the operator's own calendar (book1's check_availability, Bokun today)
      status: "done"|"reading"|"none", line,   // reading: call again in 30 seconds. none: use the plain list
      people, readAt, withPlaces: string[],    // business names that have places on at least one of the two nights
      checked: [{ doorId, business, tour, system, bookingUrl, sourceUrl,
        nights: [{ night, label, available: true|false|null, times: [{ time, free, seatsLeft? }], pricePerPerson?, total?, currency?, line, readAt }] }],
      note },                                  // available null: that calendar could not be read, never a guess
    count, tours: [{ doorId, business, offer, price?, link, source, readAt }], whichNights, more, note },   // the plain list
  darkSpots: { spots: [{ name, type, kmFromCentre, direction, townLights, lat, lng, map, free, sourceUrl, readAt }], closest?, why, whatIsThin, source, licence },
  season: { line, whatIsThin, usualHours, age, months: [{ month, year, darkNights, darkHoursPerNight, auroraNightsIfEveryNightWereClear: { from, to }, fmiBestMonth }], sources },
  missing: [{ source, effect }], missingLine?: string,   // a feed was down: say which
  sources: [{ source, sourceUrl, licence, readAt }],
  note: string
}
```
Nothing in it is an error when one feed is down: the night still comes, `missing` names the feed. `tours[].doorId` works
with `get_door`, `ask_business` and `request_booking`.

## Card idea

One column per night: `label`, `chance` large, `chanceLine` small, `advice` as the main sentence, then four rows: best hours,
cloud, Kp against `kpNeededOverhead`, moon (`darkness.moon.line`). A badge "rough outlook" when `rough`. Under the nights:
`now.line`, and a yellow line when `missingLine` is set. Source links: `kpSource.sourceUrl`, `cloud.sourceUrl`, with `readAt`.

## Example

`aurora_outlook({})` on 4 December 2026, 10:10 Finnish time:

```
{ "summary": "Rovaniemi, tonight, Friday 4 December: Clear from 02:00 to 05:00 and activity is high. Go north of the city lights.",
  "nights": [{
    "night": "2026-12-04", "label": "tonight, Friday 4 December", "rough": false,
    "chance": "very good",
    "chanceLine": "Very good: Kp 3.7 expected (Rovaniemi needs 1.5 for aurora overhead), 25 % cloud at 02:00 to 05:00.",
    "numbers": { "kp": 3.7, "kpNeededOverhead": 1.5, "cloudPercent": 25, "moonLitPercent": 15 },
    "bestHours": { "from": "02:00", "to": "05:00" },
    "darkness": { "darkFrom": "17:00", "darkTo": "08:00", "darkHours": 15, "moon": { "line": "Moon: shrinking crescent, 15 % lit, rises at 05:46." } },
    "advice": "Clear from 02:00 to 05:00 and activity is high. Go north of the city lights." }],
  "threshold": { "magneticLatitude": 63, "kpForOverhead": 1.5 },
  "missing": [] }
```

## Sources named in the answer

NOAA Space Weather Prediction Center (3 day Kp forecast, 27 day outlook, OVATION model; US public data, credit NOAA SWPC),
Finnish Meteorological Institute (open data cloud forecast and R-index, CC BY 4.0; aurora statistics pages),
Lipas (CC BY 4.0) for the dark spots, each operator's own Bokun calendar for free places.
No Open-Meteo: when the FMI cloud forecast is down the night says "Cloud cover is unknown tonight" and still gives activity and darkness.

For the card: under the nights, one row per entry of `placesTonightAndTomorrow.checked`: business, tour, each night's `line`,
a button to `bookingUrl`, and "read HH:MM" from `readAt`.
