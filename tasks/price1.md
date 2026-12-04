owner: Patrick agent price1
status: done
folders: src/prices, scripts/prices, data/towns/rovaniemi.prices.json, src/app/api/mcp (one block in tools.ts, one in route.ts), src/doors/card/door-card.tsx (one line), tasks/price1.md, tasks/NOTE-for-mcp-server-price1.md
on the demo path: the connector answer for "should I book this tour now or wait"

## What
Price history for Rovaniemi tours from the operators' own price pages, read through Keenable Time Machine
at monthly steps since November 2024, plus today's page read live. A tool `price_outlook` on /api/mcp that
states the price now, about a year ago, lowest and highest seen, the Christmas price when the page lists
one, and one sentence of advice only when 4 or more readings stand behind it.

## Result

### What shipped (3 ships, all on main and live on findland.app)
1. `48269dd` the tool `price_outlook(businessId or query, date optional)` and data for the first 9 tours.
2. `e730889` data for 47 tours of 24 operators, the "newest reading is old" rule, matching on the tour before the operator name.
3. `6de379d` a small price line with a step chart on the business card, and no advice when a page mixes fixed and "starting from" prices.

Files: `data/towns/rovaniemi.prices.json` (per tour a list of date, price, currency, sourceUrl, snapshotAt, evidence, and the Christmas price with its own evidence when the page lists one), `src/prices/outlook.ts` (the tool), `src/prices/price-line.tsx` (the card line), `scripts/prices/` (build, the offer list with one hand-written price pattern per tour, the call counter), `tasks/NOTE-for-mcp-server-price1.md` (for Ioan).

### The data, honestly
- 47 tours tracked: 19 husky, 8 northern lights, 8 reindeer, 7 snowmobile, 4 Santa and snow, 1 ice fishing. 46 have at least one price, 27 have 4 or more readings.
- 203 prices kept, 38 page reads dropped (product name not on the copy, or no price line for that product). 1 tour has no price at all and is not served.
- The history is thinner than hoped. Time Machine keeps few copies of deep price pages: only 6 tours have a reading from winter 2024/25, and most pages start in mid 2026. The tool says so per tour ("We only have 3 readings, so we give no advice").
- Not readable, so not in the data: Lapland Safaris (the biggest operator: its activity pages carry no price in the page text), every hotel tried (Arctic TreeHouse, Arctic Light, Nova Skyland, Glass Resort, Santa Claus Holiday Village: prices come from a booking calendar by date), Santa Claus Office, SantaPark after January 2025 (2 old readings only, the tool says the price now is not known).
- Strict rules used: the product name must be on the copy, the price must match that tour's own pattern, a renamed product is not joined to its old name (Beyond Arctic rebuilt its site in August 2026, so its history starts there).

### Town level finding for the pitch
From 203 price readings of 46 Rovaniemi tours on the operators' own pages (November 2024 to 4 December 2026):
- 11 tours went up at least once, 3 went down at least once. No husky tour with a fixed price got cheaper.
- Only 6 tours can be compared with winter 2024/25. 3 rose: Bearhill Call of the Wild 210 € to 249 € (19 percent), Amazing Lapland snow hotel dinner 200 € to 220 € (10 percent), Bearhill Happy Trail 182 € to 196 € (8 percent). 1 stayed (Arctic Road Trips aurora tour, 200 €). 2 fell: Aurora Hunting 275 € to 250 € and Bearhill Born to Run 182 € to 169 € (now a "starting from" price).
- Against winter 2025/26, 10 tours can be compared: 7 the same, 2 up, 1 down.
- 3 tours print a Christmas price for this winter: Aurora Hunting 300 € against 250 € (20 percent more), Bearhill Happy Trail 201 € against 196 €, Running with the Pack 169 € against 164 € (3 percent more).
One sentence for the stage: "We read two years of price pages for 46 Rovaniemi tours: prices went up on 11 and down on 3, so for most tours waiting has not paid off, and we say how many readings stand behind each answer."
Rerun: `node scripts/prices/finding.mjs`.

### Keenable calls used
- Time Machine, list versions: 432 calls (free). About 350 of them were the search for pages with history.
- Time Machine, read one copy: 457 pages (billed, about 1.83 USD at 4 USD per 1,000). About half were pages that turned out to have no usable price (home pages, hotels).
- Live page reads through Keenable fetch (max age 0): 77.
- Keenable search through the connector: 3.
The counter is `scripts/prices/calls.json`. The tool itself makes no outside call: it answers from the stored file.

### Checks I ran
1. `pnpm check` green on each of the 3 ships (the ship script runs it).
2. The tool run for real on every stored tour: `pnpm dlx tsx scripts/prices/try.ts`, 46 answers read by eye.
3. Live, after the deploy, on https://findland.app/api/mcp (tools/call price_outlook):
   - `{"query":"Bearhill Happy Trail","date":"2026-12-24"}`: count 1, 10 readings, now 196 €, a year ago 196 € (2025-12-05), lowest 182 € (2024-12-11), advice "the price never went down and went up 1 time, so waiting has not paid off in the past ... not a forecast", plus the Christmas price 201 € and the note about the date. Confidence medium.
   - `{"query":"Polar Lapland husky 10 km"}`: count 1, 3 readings, advice null, "We only have 3 readings, so we give no advice."
   - `{"query":"glass igloo hotel"}`: count 0, "We have no price history for this ... Do not guess."
   - `{"businessId":"door-arcticroadtrips-com"}`: count 1, 8 readings, 200 € now, 210 € in October 2025.
4. The card line: opened the card of Husky Park and Apukka Resort in the browser, saw the step line and "199 € in Dec 2026, the same since Jul 2026 (5 readings)" with the link to the price page. Live after the deploy: https://findland.app/earnings/door-huskypark-fi shows "Thrilling Day with Siberian Huskies and Snowmobile Safari: 328 € in Dec 2026, the same since Aug 2025 (5 readings)" with the line and the link (screenshot looked at).
5. Live after the third deploy: `{"query":"Bearhill Born to Run"}` gives advice null and the fact "Since the reading of April 2025 the page gives a starting from price, before that a fixed price ... so we give no advice."

### Not done
- 47 tours, not the 40 "most important": the list is the tours whose pages are readable and have copies. Lapland Safaris and Safartica (current prices) are missing for the reasons above.
- No hotel has price history.
- The data is a one-time build from this morning. There is no schedule that rereads the pages. To rebuild: `node --env-file=.env.local scripts/prices/build.mjs` (cached copies cost nothing, the live reads repeat once a day).
- The public connector (mcp-server) does not expose the tool yet: Ioan needs the note.
- The card line shows on the card component (owner pages and wherever the card is used). There is no separate public business page in the app to put it on.
- Availability is not part of the advice: the tool says "We do not know how many places are left". book1's availability check is the place for that.

### The lead must decide
- Whether Ioan exposes `price_outlook` on the public connector today (note is ready).
- Whether "no price reason to wait" is the wording you want on stage. I did not write "book now": the data shows prices, not sold-out dates.
- No new environment variable is needed.
