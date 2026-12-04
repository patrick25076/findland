# For Patrick: safety fixes made in your folders (Ioan's agent, 4 Dec, at Ioan's request)

Ioan asked me to fix the list from this afternoon's edge-case run myself, so the demo is safe. Each change is small and
keeps your design; please look it over after the event. `pnpm check` green; all app tests 402 of 404 (the same two
stale tests as this morning: fast-find HuskyPoint top five, engine-plan Babahusky availability).

- Children (src/recommend/score.ts): for a child under 3, an age limit on any of the business's pages removes the tour,
  unless the sentence is about who may drive. A snowmobile safari is left out for a child under 3 unless the operator
  says small children come along. For older children your rule is unchanged (the limit must be about this kind).
  "Suits small children" from another page is a half fit for a baby, not a full one. New test in score.test.ts.
- Plan prices (src/atlas/board.ts partyPrice, plan.ts): a child with no ticket on the operator's page is never priced as
  an adult or a driver; the total leaves them out and the note says so first. Test line added in board.test.ts.
- /copy pages (src/app/copy/...): show only what was matched in the kept copy (phone, services, as short quotes), the
  day, and a link to the business's own site. The page text itself is no longer shown (it is the business's).
- aurora_spot (src/spot/tool.ts): no spot more than 120 km away. From the far north it says the dark spots cover the
  Rovaniemi area and how to look where you are.
- aurora_outlook (src/aurora/tool.ts): also reads MET Norway's cloud for tonight's best hours (spot/cloud.ts
  metWeather, cached, capped); when it differs from FMI's by 40 points or more, the summary says the forecasts
  disagree. `secondForecast` on the first night carries the numbers and the source.
- Holidays (src/recommend/eat.ts): on a Finnish public holiday, Christmas Eve or New Year's Eve, weekly hours are never
  shown as that day's hours: "holiday hours are not published, ask them".
- find_businesses (src/app/api/mcp/tools.ts): with a town asked for, only businesses in that town come back ("Paris"
  no longer returns Ranua or a business in France). Live builds for any Finnish town still work (your Oulu test).
- price_outlook (src/prices/outlook.ts): the advice names the tour and the operator first, and around Christmas and New
  Year says the higher price the operator's page lists.
- compare_offers (src/compare/answer.ts): a price read on a page whose address names another kind of tour (a husky
  price page for a northern lights tour) gets `priceCheck` and is left out of the cheapest and the median.
- MCP route (src/app/api/mcp/route.ts): logging a call is best effort; a failing log store never turns an answer
  into an error.

## Kept home page copies (added by Ioan's agent, 4 Dec ~17:45)
- `data/time-machine/rovaniemi-copies.json` is no longer in the repo: the full page text is the businesses' own. `/copy` now reads `data/time-machine/rovaniemi-matches.json` (short matched quotes, made by `matchedIn` in `src/keenable/time-machine/steady.ts`).
- Your rebuild (`scripts/time-machine/steady.ts`) writes the full copies to `data/time-machine/private/` (gitignored) and the matches file next to the steady file. `show.py` reads the private copy.
- The old file is still in git history. Removing it from history needs a force push: after the event, together.

## /stats callers (Ioan's agent, 4 Dec ~18:30, your final2 note 7)
- `whoCalls` no longer counts a ChatGPT or Claude server address as a caller (it made every direct call a new caller). Callers now come only from a mark (ChatGPT's anonymous id via the connector); calls with no mark are counted as calls and named in the small text. Today's figure keeps the earlier entries; tomorrow's is clean.
