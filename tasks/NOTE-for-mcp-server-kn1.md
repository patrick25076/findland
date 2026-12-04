# Note for Ioan (mcp-server): new filters on find_businesses (kn1, 4 December)

Nothing breaks if you do nothing: the app already reads the plain signals out of the guest's words
("free", "restaurant", "indoor", "small children", "with hotel pickup", "under 80 euros", "5 year old").
Exposing the fields lets the assistant set them on purpose, which is more exact.

## Tool: find_businesses (same tool, same address https://findland.app/api/mcp)

New optional arguments. Pass them through as they are. All are optional, none changes old calls.

| Argument | Type | Meaning |
|---|---|---|
| `activity` | one of: husky, reindeer, snowmobile, northern lights, santa, ice fishing, snowshoe or hiking, skiing, sauna, ice swimming or floating, horse riding, boat or river, fishing, bike, wildlife park, restaurant, cafe, bar, place to stay, museum or culture, shop, wellness or beauty, taxi or transport, car rental, gear rental, photography, home or car service, other | Only this kind of activity or place |
| `maxPriceEur` | number | Lowest adult price on its pages is at most this |
| `freeOnly` | boolean | Only what its pages call free of charge |
| `goodWithSmallChildren` | boolean | Its pages say it suits children under 7 |
| `childAge` | integer 0 to 17 | Leaves out a stated minimum age above this |
| `setting` | "indoor" or "outdoor" | |
| `pickupIncluded` | boolean | Its pages say hotel pickup is included |
| `season` | "winter" or "summer" | |
| `language` | string, e.g. "english" | Language the guiding is given in |
| `maxDurationHours` | number | Has an activity this short |
| `groupSize` | integer | Takes a group this large |
| `noCarNeeded` | boolean | Its pages say you get there without your own car |

Suggested line for the tool description:
"Optional filters (activity, maxPriceEur, freeOnly, goodWithSmallChildren, childAge, setting, pickupIncluded,
season, language, maxDurationHours, groupSize, noCarNeeded) are answered only from each business's own pages.
A business with matchesFilters 'not stated' is unknown, not a match: say so."

## New fields in the answer

Top level, only when a filter is on:
- `filtersApplied`: the filters used. `filtersReadFromTheQuery`: the ones taken from the guest's words.
- `filterNote`: one plain sentence with how many businesses were left out. Show it when `count` is 0.
- `freePublicPlaces`: only for a free search. Up to 5 public outdoor places from Lipas (name, type,
  kmFromCentre, sourceUrl, readAt). They are not businesses and cannot be booked.

On each business:
- `tags`: what the business is like. Each tag is `{ value, evidence, source, readAt }`: the value, the sentence
  from its page, the page address, the time read. Keys: activity, duration, priceBand, smallChildren,
  minimumAge, setting, hotelPickup, season, languages, groupSizeMax, needsCar. A missing key means unknown.
  Also on get_door.
- `matchesFilters`: "yes" or "not stated". With "not stated" comes `notStatedOnItsPages` (the filter names).

Please keep `tags`, `matchesFilters`, `filterNote` and `freePublicPlaces` in what the connector passes on. If
the connector cuts answers for size, `tags` can go down to value and source per key.

## Example

Call:
```json
{ "name": "find_businesses", "arguments": { "query": "husky safari", "town": "Rovaniemi", "pickupIncluded": true, "childAge": 4 } }
```
Answer (shortened):
```json
{
  "count": 5,
  "filtersApplied": { "pickupIncluded": true, "childAge": 4 },
  "filterNote": "Filters are answered from the businesses' own pages, read on 2026-12-04. A business passes only when its pages state it. ...",
  "businesses": [
    {
      "doorId": "door-huskypoint-fi",
      "name": "Husky Point",
      "matchesFilters": "yes",
      "tags": {
        "hotelPickup": { "value": "yes", "evidence": "prices include: 2 hour husky safari, ... return transport from your hotel", "source": "https://huskypoint.fi/en/winter-safaris/deeper-forest", "readAt": "2026-12-04T..." },
        "minimumAge": { "value": 3, "evidence": "Price/Child: 3-12 yrs.: EUR 165", "source": "https://huskypoint.fi/en/winter-safaris/deeper-forest", "readAt": "2026-12-04T..." }
      }
    }
  ]
}
```

# Round 2 (kn1, 4 December afternoon): tags per tour

Nothing breaks if you do nothing. Three things are new in the app's answers. Please pass them on.

## find_businesses: `matchingOffer` on each business

When a filter is on, price, duration, age, pickup, season and group size are answered by ONE tour of the
business, the one that is the activity asked for. Before, the cheapest thing the business sells could pass
"under 100 euros" for a tour that costs 240.

```json
"matchesFilters": "yes",
"matchingOffer": {
  "title": "<name of the tour>",
  "page": "<address of the tour's own page>",
  "tags": {
    "pricePerAdultEur": { "value": 65, "evidence": "<the sentence on the page>", "source": "<page address>", "readAt": "2026-12-04T..." },
    "durationHours":    { "value": 0.5, "evidence": "<the sentence on the page>", "source": "<page address>", "readAt": "2026-12-04T..." }
  }
}
```
Keys in `tags`: pricePerAdultEur, durationHours, minimumAge, setting, hotelPickup, season, groupSizeMax. A
missing key is unknown. Show the tour's title and price in the card, not the business's "from" price.
Two more filters are now read from the guest's words: "shorter than 2 hours" (maxDurationHours) and
"group of 10" (groupSize).

## compare_offers: 7 optional filters and `tourTags` on each row

New optional arguments: `maxPriceEur`, `childAge`, `pickupIncluded`, `maxDurationHours`, `groupSize`,
`season` ("winter" or "summer"), `setting` ("indoor" or "outdoor"). Each row is one tour and is checked by
its own page. Rows that state otherwise are left out. New in the answer: `filtersApplied`, `filterNote`, and
on each row `tourTags` (same shape as matchingOffer), `matchesFilters` ("yes" or "not stated").

Example call: `{ "name": "compare_offers", "arguments": { "kind": "husky safari", "maxPriceEur": 100 } }`

## get_door: `tourTags`

A list of up to 30 tours of the business, each `{ title, page, tags }` as above.
