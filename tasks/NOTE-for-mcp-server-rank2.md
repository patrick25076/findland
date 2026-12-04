# For Ioan: recommend now answers where to eat (rank2)

No argument changed. `recommend {need, traveller}` takes a question like "family dinner with local food, child of 6, near Santa Claus Village, Sunday". The day goes in `traveller.dates.from` or as a weekday in `need`.

Field names are the same: `best`, `cheaper`, `different`, `alsoGood`, `skip`, `closeCall`, `forTraveller`, `summary`, `thin`, `method`, and in every pick `whyThisForYou`, `tradeOff`, `confirmFirst`, `notKnown`, `sourceUrl`, `readAt`, `score`.

What differs for a place to eat:
- `pricePerAdultEur` is always null. Read `priceStated.line` (a menu range or the Wikivoyage price, with the source).
- New per pick: `hours` (the hours for the day, or "Hours not checked"), `away` (distance), `kindOfPlace`, `usesWikivoyage`, `doorId` can be null (a place only in the Wikivoyage guide).
- `bookFirst` is not in an eating answer. No calendar is read.
- New top field `licence`: the Wikivoyage CC BY-SA 4.0 line. Show it when a pick has `usesWikivoyage: true`.
- `thin` is `true` with no picks when nothing passes, as for tours. With picks it is a list of strings.
- `kind` is "place to eat".
