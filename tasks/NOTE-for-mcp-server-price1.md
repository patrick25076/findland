# Note for Ioan (mcp-server): expose price_outlook

From price1, 4 December 2026. I did not touch `mcp-server/`. The tool is live on `https://findland.app/api/mcp`.

## Tool
- Name: `price_outlook`
- Title: Price history of a tour: book now or wait
- Read only. No outside call at answer time: it reads a stored file, so it answers in milliseconds.

## Arguments
| Name | Type | Needed | Meaning |
|---|---|---|---|
| `businessId` | string | one of the two | Door id from `find_businesses` (`doorId`) |
| `query` | string | one of the two | The tour in plain words, e.g. `husky safari` or `Bearhill Happy Trail` |
| `date` | string `YYYY-MM-DD` | no | The day the guest wants to go. Adds a Christmas note when the page lists a Christmas price |

## Answer shape
```
{
  count: number,                 // 0 = we hold no price history: say so, do not guess
  more?: number,                 // matches beyond the 5 shown
  howToRead: string,
  coverage: string,              // how many tours and which operators have history
  note?: string,                 // only when count is 0
  outlooks: [{
    business, doorId?, product, priceMeans, source,
    readings: number, firstReading, lastReading,          // dates YYYY-MM-DD
    now:     { price, currency, date, source, readAt, readHow, evidence, christmasPrice?, christmasEvidence? },
    yearAgo: { ...same fields, changeSincePercent } | null,
    lowest:  { ...same fields },
    highest: { ...same fields },
    changes: [{ from, to, percent, lastSeenOld, firstSeenNew }],
    seasonOnPage: { usualPrice, christmasPrice, christmasIsHigherByPercent, evidence, source, readAt } | null,
    facts: string[],             // plain sentences, always present
    advice: string | null,       // null when fewer than 4 readings
    verdict: "no_price_reason_to_wait" | "no_clear_pattern" | "no_advice",
    confidence: "none" | "low" | "medium",
    basis: string,               // "10 readings of the operator's own page between December 2024 and December 2026"
    limits: string,
    history: [{ date, price, christmasPrice?, readAt, source, evidence }]
  }]
}
```

## What the assistant must keep when you pass it on
- `advice` is what happened before, never a forecast. Keep `basis` and `confidence` next to it.
- Every price has `source` (the operator's page) and `readAt` (when that copy was taken). Keep both.
- `count: 0` and `advice: null` are real answers. Do not replace them with a guess.
- If you shorten the answer, drop `history` first, then `changes`. Keep `now`, `yearAgo`, `facts`, `advice`, `basis`, `confidence`, `limits`.

## One example
Call:
```
{ "name": "price_outlook", "arguments": { "query": "Bearhill Call of the Wild", "date": "2026-12-20" } }
```
Answer (shortened):
```
{
  "count": 1,
  "outlooks": [{
    "business": "Bearhill Husky",
    "product": "Call of the Wild Tour (1.5 hour self-driven husky tour)",
    "priceMeans": "per adult",
    "source": "https://bearhillhusky.com/winter-tours/call-of-the-wild",
    "readings": 8, "firstReading": "2025-01-14", "lastReading": "2026-12-04",
    "now": { "price": 249, "currency": "EUR", "date": "2026-12-04", "readHow": "read from the page on that day",
             "evidence": "Available 30.11.2026 – 04.04.2027** **Price: 249,00€ / adult (17+), 207,00€ / teen (12-16)" },
    "yearAgo": { "price": 229, "date": "2025-07-16", "changeSincePercent": 9 },
    "lowest": { "price": 210, "date": "2025-01-14" },
    "highest": { "price": 249, "date": "2026-06-01" },
    "advice": "The price has been 249 € since the reading of June 2026. It was 229 € in July 2025, 8 percent less than now. In 8 readings of the operator's own page between January 2025 and December 2026 the price never went down and went up 2 times, so waiting has not paid off in the past. If the date suits you, there is no price reason to wait. This is what happened before, not a forecast.",
    "verdict": "no_price_reason_to_wait",
    "confidence": "medium"
  }]
}
```

## Suggested description for the public connector
"What a tour in Rovaniemi cost before, from the operator's own price page: the price now, about a year ago,
the lowest and highest seen, the Christmas price when the page lists one, and one sentence on booking now
or waiting. Advice is given only when 4 or more readings exist and it describes the past, not a forecast."
