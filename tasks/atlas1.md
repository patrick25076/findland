owner: Patrick's agent (atlas1)
status: done
folders: src/atlas (new), data/atlas (new), src/app/api/mcp (one small block in tools.ts, three tools in route.ts), README.md (one line under Built with), tasks/atlas1.md, tasks/NOTE-for-mcp-server-atlas1.md
on the demo path: the public connector (strangers on the train plan their real weekend)

## What
Bring the best fitting tools and open data from Atlas (the owner's travel app from October 2026,
https://github.com/patrick25076/atlas, reused with the organisers' permission) into Findland:
get_there, local_conditions and plan_weekend. No Atlas key, database or Blob store is used.

## What Atlas has (read 4 December from README.md, docs/architecture.md, docs/data-inventory.md, lib/agent-tools.ts)

Licence and terms are as Atlas's own docs state them. Fit is for a visitor to Rovaniemi, 1 to 5.

| Tool or data set in Atlas | What it does | Licence or terms (Atlas docs) | Key? | Fit | Effort |
|---|---|---|---|---|---|
| `lib/kiwi.ts`: Kiwi.com public MCP flight search | live flight prices and booking links, behind one gate: memo, pacing, daily cap, circuit breaker on 403/429 | Kiwi's public server, no key; prices are quotes | no | 5 | 1 h |
| `lib/sun.ts`: sunrise and sunset (NOAA solar equations) | daylight hours for any place and date, pure maths | own code, no data | no | 5 | 10 min |
| MET Norway locationforecast (`scripts/ingest/weather.ts`) | weather forecast per place | CC BY 4.0 (Atlas README), needs an identifying User-Agent, honour Expires | no | 5 | 40 min |
| `lib/plan.ts`: the day planner | day by day plan with typed items (when, what, kind, cost, note), food and a total | own code; in Atlas the model writes it (Bedrock) from Wikivoyage, Foursquare, Tavily | Bedrock, Foursquare, Tavily in Atlas | 5 for the shape, 0 for the keys | 2 h without a model |
| Holidays (`holidays.json`) | public holidays per country | Nager.Date, open source | no | 4 | 15 min |
| Climate normals (`climate.json`, RVN present) | typical daily high and rain per month | NASA POWER 2001 to 2025, free, no key | no | 4 | 15 min |
| Wikivoyage sights (`lib/sights.ts`) | see, do, eat listings with coordinates | CC BY-SA 4.0, attributed | no | 4 | 40 min |
| `lib/memo.ts`: TtlLru and InFlight | bounded memo, one request per key in flight | own code | no | 4 (needed by the Kiwi gate) | 5 min |
| Ground graph (GTFS feeds) | train and coach times across Europe | mixed per feed; no Finnish feed in it | no | 1 (VR is not in it) | not today |
| City event feeds (`lib/events/sources.ts`) | events from 20 cities' own open feeds | ODbL, CC BY, city terms | no | 1 (no Finnish city) | not today |
| Price boards, deals, wild trips, combos, long stays, group trips | cheapest places to fly from an airport, multi country trips | Kiwi quotes, stored in Atlas's Blob and Postgres | Blob, Postgres | 1 | no |
| Hotels (`lib/liteapi.ts`), hotel deals | hotel prices | LiteAPI, keyed, paid | yes | 3 but not allowed here | no |
| Restaurants (`lib/foursquare.ts`) | rated places to eat | Foursquare, keyed | yes | 3 but not allowed here | no |
| Web research (`lib/tavily.ts`) | live web search for the planner | Tavily, keyed | yes | 0 (Findland has Keenable) | no |
| Travelpayouts cached fares and links | one way fares, commission links | partner token | yes | 0 | no |
| Countries, visa, costs, advisories, plugs | country facts | Wikidata CC0, Passport Index MIT, World Bank CC BY 4.0 | no | 2 | not today |
| Airports and cities (`airports.json`, `cities.json`) | code to name and coordinates | OurAirports public domain; cities from Travelpayouts (partner terms) | no | 3 (only a short list of city to airport code is needed) | 10 min, written by hand |

## My pick of the top three for today
1. **get_there** from `lib/kiwi.ts` + `lib/memo.ts`: flights to Rovaniemi (RVN) with Atlas's protections, the daily cap lowered to 300, plus VR trains and the airport bus as links with stated facts.
2. **local_conditions** from the MET Norway use and `lib/sun.ts`, plus Nager.Date holidays and the NASA POWER normals for Rovaniemi.
3. **plan_weekend** on the shape of `lib/plan.ts` (days, typed items, cost, note, total), but with no model writing it: every line comes from Findland's own tools and names its source.

Open data from Atlas that adds real facts about Rovaniemi: Wikivoyage listings (CC BY-SA 4.0), NASA POWER
climate normals, Nager.Date holidays. Events feeds: none of Atlas's 20 cities is in Finland.

## Result: what shipped (4 December)

Three new read-only tools are live on https://findland.app/api/mcp. All code is in `src/atlas/`, data in `data/atlas/`.
No new environment variable is needed. No Atlas key, database or stored data service is used.

| Ship | Commit | What |
|---|---|---|
| 1 | ac792f2 | this task file with the Atlas table and the three picks |
| 2 | e1fdf7b | `get_there`: flight quotes from Kiwi.com, real train times, the airport bus |
| 3 | 9169f03 | `local_conditions`: weather by the hour, daylight, what to wear, holidays |
| 4 | f89d2de | `plan_weekend`: the day by day plan from checked facts |
| 5 | d2cf85d | a full tour moves to a free day, 12 tests, README credit, note for Ioan |
| 6 | 367d495, 1bf3a14, 94997c0 | more operators tried when a tour is full, guide text cleaned as outside text, test products left out |

### What was taken from Atlas, and what was not
- `src/atlas/kiwi.ts` from `lib/kiwi.ts`: the same public Kiwi.com MCP server (no key), with Atlas's protections made
  stricter and shared between all instances through our store: a 3 hour memo per exact search, one request for
  identical searches in flight, a hard cap of 300 searches a day for the whole site (counted before a search leaves; if the
  counter cannot be read no search is sent), any refusal (403, 429 or another 4xx) stops all searches for one hour, a
  failure for 5 minutes, no retries against a refusal.
- `src/atlas/sun.ts` from `lib/sun.ts`: sunrise and sunset maths.
- `src/atlas/wikivoyage.ts` from `lib/sights.ts`: the listing reader, extended to keep hours, price, directions and the
  guide's price level for places to eat, and to mark dead links.
- `src/atlas/plan.ts` takes the shape of `lib/plan.ts` (days, typed items with time, cost and note, a total). In Atlas a
  model wrote the plan from Wikivoyage, Foursquare and Tavily. Here no model is used: rules pick each line from our data.
- Data files from Atlas's `public/data`: the Rovaniemi row of the NASA POWER climate normals and the Finnish public
  holidays (`data/atlas/`), both used only as a fallback or a "usual for the month" line.
- Not taken: the hotel, restaurant rating, web research and cached fare parts (keys we must not use), the price boards
  and the fare database, the ground graph (no Finnish feed in it), the events feeds (no Finnish city).

### Open data added, with licences
| Source | Used for | Licence or terms | Key |
|---|---|---|---|
| Kiwi.com public flight search (MCP) | flight quotes and booking links | public server, no key; a quote, not a fare promise | no |
| Fintraffic / digitraffic.fi rail API | real train times to and from Rovaniemi | CC BY 4.0, credit "Fintraffic / digitraffic.fi" | no |
| MET Norway Locationforecast | weather by the hour | CC BY 4.0 and NLOD 2.0, identifying User-Agent, read at most once an hour here | no |
| Wikivoyage, the Rovaniemi guide | 121 listings: 20 sights, 33 things to do, 44 places to eat, 24 bars, with hours and prices as written | CC BY-SA 4.0, credit and link in every answer | no |
| Nager.Date | Finnish public holidays | open source project, free API | no |
| NASA POWER (through Atlas's file) | usual daily high for the month in Rovaniemi | open data, credit NASA POWER | no |
| airportbus.fi, the operator's own pages | airport bus and Santa's Express ticket prices | read only, one read per 12 hours | no |
| alko.fi opening hours page | one checked Sunday closure fact | read once by hand on 4 December | no |

The one that fits best and was added: **Wikivoyage listings**. They give the plan real sights and places to eat with
hours and prices. Climate normals and holidays were added too because they were small. Atlas's event feeds cover 20
cities and none is in Finland, so no events feed was added.
VR's own timetable and prices: not used. The open Fintraffic data has the times, not the prices, so the train price says
"not checked" and links to https://www.vr.fi/en.

## Checks I ran

1. `pnpm check` green on every ship (the ship command runs it).
2. Tests: `pnpm dlx tsx --test src/atlas/atlas.test.ts` gives `# pass 12 # fail 0` on recorded answers (no network).
3. Live site, 4 December about 09:00 to 09:15 UTC, through https://findland.app/api/mcp:

```
get_there {"from":"London","date":"2026-12-11","returnDate":"2026-12-13","people":2}   HTTP 200 in 4.3 s (0.2 s repeated)
flights ok | 15 flights found to Rovaniemi airport (RVN) for 2 people. priceTotalEur is for everybody together, there and back.
   cheapest 695 EUR total, LGW to RVN 2026-12-11 18:55 -> 2026-12-12 00:15 changes 0 https://kiwi.com/u/zhx3ust8qu read 2026-12-04T08:58:00.554Z
   fastest 829 EUR total, SEN to RVN 2026-12-11 06:50 -> 2026-12-11 12:05 changes 0 https://kiwi.com/u/zuv7jx8dxx
   cheapest with no change 766 EUR total, LGW to RVN 2026-12-11 18:55 -> 2026-12-12 00:15 changes 0 https://kiwi.com/u/4jg34s64qc
trains ok 7 direct trains on 2026-12-11. Times are the planned timetable in Finnish time. | licence CC BY 4.0 | read 2026-12-04T08:57:57.071Z
   IC 35 day train 05:03 -> 14:41 578 min | IC 23 day train 08:20 -> 16:46 506 min | IC 25 day train 12:20 -> 20:23 483 min | IC 27 day train 14:20 -> 22:45 505 min
   PYO 265 night train 19:29 -> 07:20 711 min | PYO 267 night train 21:19 -> 09:58 759 min | PYO 273 night train 23:13 -> 10:59 706 min
bus 8 EUR adult, read live from the operator's ticket shop 2026-12-04T09:03:12.218Z | "meets arriving flights at the airport. The service operates between 9:00 and 21:00."

local_conditions {"days":3}   HTTP 200 in 0.3 s
MET Norway (Norwegian Meteorological Institute), Locationforecast | CC BY 4.0 and NLOD 2.0 | read 2026-12-04T08:53:38.653Z
   2026-12-04 Friday -11 to 1 C, feels -11 | 13 hours listed | Sun up 10:19 to 13:54 (3 h 34 min)
   2026-12-05 Saturday -1 to 2 C, feels -5 | 24 hours listed | Sun up 10:23 to 13:51 (3 h 27 min)
   2026-12-06 Sunday -3 to 2 C, feels -8 | 16 steps | Sun up 10:27 to 13:48 (3 h 21 min) | holiday Independence Day
   A usual December day in Rovaniemi reaches about -7 C, with about 1.8 mm of snow or rain a day (average of 2001 to 2025).

plan_weekend, the five profiles, each called twice (first answer 6.4 to 7.3 s, repeated 0.3 to 1.0 s), after ship 1bf3a14:
   1 couple on a budget:   husky ride 14:45 free for 2, 65 EUR each; aurora tour 20:00 free for 2, 99 EUR each; cost 316 to 338 EUR
   2 family with a 4 year old: the reindeer pick is "full" on Saturday (not on sale that day); Santa Claus Village and Santapark on Sunday
   3 four friends:        snowmobile 10:00 free for 4, 119 EUR each; sauna evening 16:00 free for 4, 195 EUR each; husky pick full on Sunday; cost 1240 to 1300 EUR
   4 solo photographer:   aurora tour with camera on Sunday (the clearer night) free for 1 at 19:00, 19:30, 20:00, 21:00; cost 125 to 135 EUR
   5 only one evening:    dinner from the guide, aurora tour 20:00 free for 2; cost 240 to 258 EUR
```

4. The answer guard of sec1 (`scripts/safety/guard-diff.mts`) on the five saved plans: `TOTAL 1018 texts, 0 changed`.
5. Protections seen working: the Kiwi counter logged `search 1 of 300 today`; the 2 seconds between reads of one booking
   system held (three reads took about 6 s); the new limit of 20 `plan_weekend` calls a day per user stopped my own testing.

**Not verified live:** the last ship (94997c0: wider fallback when a pick is full, test products left out) for
`plan_weekend`. My address had used its 20 plan calls of the day, and I did not work around the limit. `get_there` and
`local_conditions` answered correctly on the live site after that ship. The five outputs below are from the same code run
in my worktree against the live sources at 09:21 UTC.

## The five visitor profiles (each run twice 15 seconds apart, second answer shown)

Shortened for the page: each line keeps when, what, operator, price, availability, source and read time. The full
answer also has notes per line (what was not checked, distance, hours as written), alternatives and booking links.
Run them again: `pnpm dlx tsx src/atlas/try-profiles.ts <folder>`.

### Profile 1: Couple on a budget

Input: `{"arrival": "2026-12-04T19:00", "departure": "2026-12-06T17:00", "people": 2, "interests": ["husky", "northern lights"], "budget": "low"}`

```
Friday 2026-12-04 (in town: night)
  weather: -11 to 1 C, feels like -11 C at the coldest, wind up to 4.9 m/s, 0.1 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:19 to 13:54 (3 h 34 min). Enough light to be outsi
  1. [02:00] northern lights: Watch for northern lights on your own. Very good: Kp 3.7 expected (Rovaniemi n | 0 EUR each, 0 total
       not checked: No booking. A forecast, not a promise.
       source: Findland aurora_outlook: NOAA Space Weather Prediction Cente https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecas read 2026-12-04T09:21
Saturday 2026-12-05 (in town: morning, afternoon, evening, night)
  weather: -1 to 2 C, feels like -5 C at the coldest, wind up to 5.9 m/s, 0.3 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:23 to 13:51 (3 h 27 min). Enough light to be outsi
  1. [morning, start time not checked] sight: Santa Claus Village: Located right on the old computed place of the Arctic Cir | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [lunch] food: Alvari food and drink: The restaurant at the railway station is not bad or too | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  3. [14:45] activity: Arctic Paws — 2 km Family-Friendly Husky Ride at Lapland Winter Park with StayLapland | 65 EUR each, 130 total
       free: Room for 2 on 2026-12-05 at 14:45, 15:15. Read from the operator's booking system. Nothing is held: it can sell out.
       source: StayLapland's booking system (Bokun) https://widgets.bokun.io/online-sales/782510e3-31e2-40c8-aca2-d472d49a read 2026-12-04T09:21
  4. [evening, start time not checked] food: Bord: Restaurant of the Scandic hotel. In addition to normal à la carte there  | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  5. [20:00] northern lights: Lakeside Aurora’s Paparazzi Photography with Sunny Safari | 99 EUR each, 198 total
       free: Room for 2 on 2026-12-05 at 20:00. Read from the operator's booking system. Nothing is held: it can sell out.
       source: Sunny Safari's booking system (Bokun) https://widgets.bokun.io/online-sales/55074cab-228d-4d58-9339-f6357ea6 read 2026-12-04T09:21
Sunday 2026-12-06 (in town: morning)
  weather: -3 to 2 C, feels like -8 C at the coldest, wind up to 4.3 m/s, 1.9 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:27 to 13:48 (3 h 21 min). Enough light to be outsi
  public holiday: Independence Day
  1. [morning, start time not checked] sight: Arktikum Science Centre: One of the best museums and science centres in Finlan | price as the guide writes it: €18 for adults, €11 for students, th
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [lunch] food: Rollo Rafla | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
cost of the paid activities for everybody: 316 to 338 EUR (the picks as shown: 328 EUR)
not checked: Opening hours on your exact days for restaurants and sights. Pickup places, age limits, child prices and what clothing each operator lends. How to get between places: only straight-line distances from the town centre are given.
```

### Profile 2: Family with a 4 year old

Input: `{"arrival": "2026-12-05T11:00", "departure": "2026-12-07T14:00", "people": 3, "childAges": [4], "interests": ["santa", "reindeer"], "budget": "mid"}`

```
Saturday 2026-12-05 (in town: afternoon, evening, night)
  weather: -1 to 2 C, feels like -5 C at the coldest, wind up to 5.9 m/s, 0.3 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:23 to 13:51 (3 h 27 min). Enough light to be outsi
  1. [lunch] food: Bord: Restaurant of the Scandic hotel. In addition to normal à la carte there  | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [afternoon, start time not checked] activity: Reindeer farm visit and short 500 meter safari 10:30-12:30 with NortsaV Tours | 95 EUR each, 285 total
       full: Not bookable online on 2026-12-05: their calendar shows nothing on sale that day. It does not say if that means sold o
       source: NortsaV Tours's booking system (Bokun) https://widgets.bokun.io/online-sales/4a2dfd9b-6691-41da-9898-a0924f9e read 2026-12-04T09:21
  3. [evening, start time not checked] food: Da Zhong Hua: Chinese with Lappish tint in some dishes. Also sushi. Lunch buff | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  4. [05:00] northern lights: Watch for northern lights on your own. Good: Kp 3.7 expected (Rovaniemi needs  | 0 EUR each, 0 total
       not checked: No booking. A forecast, not a promise.
       source: Findland aurora_outlook: NOAA Space Weather Prediction Cente https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecas read 2026-12-04T09:21
Sunday 2026-12-06 (in town: morning, afternoon, evening, night)
  weather: -3 to 2 C, feels like -8 C at the coldest, wind up to 4.3 m/s, 1.9 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:27 to 13:48 (3 h 21 min). Enough light to be outsi
  public holiday: Independence Day
  1. [morning, start time not checked] sight: Santa Claus Village: Located right on the old computed place of the Arctic Cir | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [lunch] food: Lappish Restaurant Gaissa: Lapland style restaurant. Awarded with the Chaîne d | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  3. [afternoon, start time not checked] sight: Santapark: Underground amusement park within walking distance from Santa Claus | price as the guide writes it: €39-49/adults
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  4. [evening, start time not checked] food: Restaurant Himo: Asian restaurant specialising in Japanese food. Run and maint | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  5. [23:00] northern lights: Watch for northern lights on your own. Good: Kp 3 expected (Rovaniemi needs 1. | 0 EUR each, 0 total
       not checked: No booking. A forecast, not a promise.
       source: Findland aurora_outlook: NOAA Space Weather Prediction Cente https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecas read 2026-12-04T09:21
Monday 2026-12-07 (in town: morning)
  weather: -3 to -1 C, feels like -8 C at the coldest, wind up to 4.7 m/s, 0 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:30 to 13:45 (3 h 14 min). Enough light to be outsi
  1. [morning, start time not checked] sight: Jätkänkynttilä bridge: Accomplished in 1989, the bridge has become one of the  | price as the guide writes it: Free
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
cost of the paid activities for everybody: 0 to 0 EUR (the picks as shown: 0 EUR)
not checked: Opening hours on your exact days for restaurants and sights. Pickup places, age limits, child prices and what clothing each operator lends. How to get between places: only straight-line distances from the town centre are given.
```

### Profile 3: Four friends who want snowmobiles

Input: `{"arrival": "2026-12-04T20:00", "departure": "2026-12-06T18:00", "people": 4, "interests": ["snowmobile", "husky", "sauna"], "budget": "mid"}`

```
Friday 2026-12-04 (in town: only passing through on this day)
  weather: -11 to 1 C, feels like -11 C at the coldest, wind up to 4.9 m/s, 0.1 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:19 to 13:54 (3 h 34 min). Enough light to be outsi
Saturday 2026-12-05 (in town: morning, afternoon, evening, night)
  weather: -1 to 2 C, feels like -5 C at the coldest, wind up to 5.9 m/s, 0.3 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:23 to 13:51 (3 h 27 min). Enough light to be outsi
  1. [10:00] activity: Snowmobile Safari into the Arctic Wilderness – 2 Hours with Lapland Legacy | 119 EUR each, 476 total
       free: Room for 4 on 2026-12-05 at 10:00, 13:00. Read from the operator's booking system. Nothing is held: it can sell out.
       source: Lapland Legacy's booking system (Bokun) https://widgets.bokun.io/online-sales/e7b35bc6-29d7-4a99-9752-d65807fb read 2026-12-04T09:22
  2. [lunch] food: Bord: Restaurant of the Scandic hotel. In addition to normal à la carte there  | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  3. [16:00] activity: LAPPISH EVENING WITH A SAUNA AND JACUZZI with HELIOS TOUR | 195 EUR each, 780 total
       free: Room for 4 on 2026-12-05 at 16:00. Read from the operator's booking system. Nothing is held: it can sell out.
       source: HELIOS TOUR's booking system (Bokun) https://widgets.bokun.io/online-sales/d8b7e01a-c9c3-4196-87bd-368c0bc7 read 2026-12-04T09:22
  4. [evening, start time not checked] food: Da Zhong Hua: Chinese with Lappish tint in some dishes. Also sushi. Lunch buff | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  5. [05:00] northern lights: Watch for northern lights on your own. Good: Kp 3.7 expected (Rovaniemi needs  | 0 EUR each, 0 total
       not checked: No booking. A forecast, not a promise.
       source: Findland aurora_outlook: NOAA Space Weather Prediction Cente https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecas read 2026-12-04T09:21
Sunday 2026-12-06 (in town: morning)
  weather: -3 to 2 C, feels like -8 C at the coldest, wind up to 4.3 m/s, 1.9 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:27 to 13:48 (3 h 21 min). Enough light to be outsi
  public holiday: Independence Day
  1. [morning, start time not checked] activity: Husky Wild Running with Sunny Safari | 169 EUR each, 676 total
       full: Not bookable online on 2026-12-06: their calendar shows nothing on sale that day. It does not say if that means sold o
       source: Sunny Safari's booking system (Bokun) https://widgets.bokun.io/online-sales/55074cab-228d-4d58-9339-f6357ea6 read 2026-12-04T09:22
  2. [lunch] food: Lappish Restaurant Gaissa: Lapland style restaurant. Awarded with the Chaîne d | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
cost of the paid activities for everybody: 1240 to 1300 EUR (the picks as shown: 1256 EUR)
not checked: Opening hours on your exact days for restaurants and sights. Pickup places, age limits, child prices and what clothing each operator lends. How to get between places: only straight-line distances from the town centre are given.
```

### Profile 4: Solo photographer for the aurora

Input: `{"arrival": "2026-12-05T09:00", "departure": "2026-12-08T10:00", "people": 1, "interests": ["photography", "northern lights"], "budget": "mid"}`

```
Saturday 2026-12-05 (in town: afternoon, evening, night)
  weather: -1 to 2 C, feels like -5 C at the coldest, wind up to 5.9 m/s, 0.3 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:23 to 13:51 (3 h 27 min). Enough light to be outsi
  1. [lunch] food: Bord: Restaurant of the Scandic hotel. In addition to normal à la carte there  | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [afternoon, start time not checked] sight: Jätkänkynttilä bridge: Accomplished in 1989, the bridge has become one of the  | price as the guide writes it: Free
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  3. [evening, start time not checked] food: Da Zhong Hua: Chinese with Lappish tint in some dishes. Also sushi. Lunch buff | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  4. [05:00] northern lights: Watch for northern lights on your own. Good: Kp 3.7 expected (Rovaniemi needs  | 0 EUR each, 0 total
       not checked: No booking. A forecast, not a promise.
       source: Findland aurora_outlook: NOAA Space Weather Prediction Cente https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecas read 2026-12-04T09:21
Sunday 2026-12-06 (in town: morning, afternoon, evening, night)
  weather: -3 to 2 C, feels like -8 C at the coldest, wind up to 4.3 m/s, 1.9 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:27 to 13:48 (3 h 21 min). Enough light to be outsi
  public holiday: Independence Day
  1. [morning, start time not checked] sight: Arctic Arboretum: The arboretum is about 7 hectares in size and on the souther | price as the guide writes it: Free of charge
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [lunch] food: Lappish Restaurant Gaissa: Lapland style restaurant. Awarded with the Chaîne d | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  3. [afternoon, start time not checked] sight: Santa Claus Village: Located right on the old computed place of the Arctic Cir | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  4. [evening, start time not checked] food: Restaurant Himo: Asian restaurant specialising in Japanese food. Run and maint | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  5. [19:30] northern lights: Northern Lights Wilderness Tour with Professional Camera with Taava Reindeer Farm | 129 EUR each, 129 total
       free: Room for 1 on 2026-12-06 at 19:00, 19:30, 20:00, 21:00. Read from the operator's booking system. Nothing is held: it c
       source: Taava Reindeer Farm's booking system (Bokun) https://widgets.bokun.io/online-sales/742e39de-bff2-46aa-a66c-d762ab3b read 2026-12-04T09:22
Monday 2026-12-07 (in town: morning, afternoon, evening, night)
  weather: -3 to -1 C, feels like -8 C at the coldest, wind up to 4.7 m/s, 0 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:30 to 13:45 (3 h 14 min). Enough light to be outsi
  1. [morning, start time not checked] sight: Swimming Hall Vesihiisi: Swimming hall with indoor and outdoor pools. Gym and  | price as the guide writes it: Adults €8, students €5, children €1.
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [lunch] food: Hanki Korean Restaurant: Small Korean restaurant. Excellent and authentic Kore | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  3. [evening, start time not checked] food: Massimo: Italian pizzeria opened in 2022. | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  4. [20:00] northern lights: Watch for northern lights on your own. Fair: largest Kp of the day about 3 exp | 0 EUR each, 0 total
       not checked: No booking. A forecast, not a promise.
       source: Findland aurora_outlook: NOAA Space Weather Prediction Cente https://services.swpc.noaa.gov/text/27-day-outlook.txt read 2026-12-04T09:21
Tuesday 2026-12-08 (in town: only passing through on this day)
  weather: -3 to -2 C, feels like -8 C at the coldest, wind up to 4.8 m/s, 0 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:34 to 13:42 (3 h 08 min). Enough light to be outsi
cost of the paid activities for everybody: 125 to 135 EUR (the picks as shown: 129 EUR)
not checked: Opening hours on your exact days for restaurants and sights. Pickup places, age limits, child prices and what clothing each operator lends. How to get between places: only straight-line distances from the town centre are given.
```

### Profile 5: Only one evening

Input: `{"arrival": "2026-12-05T16:00", "departure": "2026-12-06T09:00", "people": 2}`

```
Saturday 2026-12-05 (in town: evening, night)
  weather: -1 to 2 C, feels like -5 C at the coldest, wind up to 5.9 m/s, 0.3 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:23 to 13:51 (3 h 27 min). Enough light to be outsi
  1. [evening, start time not checked] food: Bord: Restaurant of the Scandic hotel. In addition to normal à la carte there  | price not stated in the guide
       not checked: No booking needed as far as the guide says. Not checked for your day.
       source: Wikivoyage, the Rovaniemi guide (CC BY-SA 4.0) https://en.wikivoyage.org/wiki/Rovaniemi read 2026-12-04T09:21
  2. [19:30] northern lights: Rovaniemi: Northern Lights Group Tour - Guaranteed View BookLapland with Finland Northern Lights | 119 EUR each, 238 total
       free: Room for 2 on 2026-12-05 at 18:00, 18:30, 19:00, 19:30, 20:00. Read from the operator's booking system. Nothing is hel
       source: Finland Northern Lights's booking system (Bokun) https://widgets.bokun.io/online-sales/d193708a-eb46-49f1-b653-aa401889 read 2026-12-04T09:22
Sunday 2026-12-06 (in town: only passing through on this day)
  weather: -3 to 2 C, feels like -8 C at the coldest, wind up to 4.3 m/s, 1.9 mm of snow or rain. | wear: Base layer, warm mid layer, winter jacket, lined trousers or long john
  Sun up 10:27 to 13:48 (3 h 21 min). Enough light to be outsi
  public holiday: Independence Day
cost of the paid activities for everybody: 230 to 240 EUR (the picks as shown: 238 EUR)
not checked: Opening hours on your exact days for restaurants and sights. Pickup places, age limits, child prices and what clothing each operator lends. How to get between places: only straight-line distances from the town centre are given.
```

### What the five runs show, honestly
- Good: every paid line is a real tour with a price, and 6 of 8 paid lines carry free start times read from the
  operator's booking system for the right number of people. The aurora tour goes on the clearer night. Sunday is marked
  as Independence Day. A place the guide says is closed that weekday is not picked.
- Weak: 2 of 8 paid picks stayed "full" (family reindeer on Saturday, husky for four on Sunday). The plan says so, leaves
  them out of the total and lists alternatives, but it did not find a bookable one within two calls. Reason: booking
  systems may be read once every 2 seconds, so one answer has time for 2 or 3 calendars.
- Weak: meals come from a travellers' guide. The day of the week is checked against the guide's hours, the time of day is
  not (profile 2 has a lunch at a place whose hours in the guide start at 15:00). The line prints the hours as written.
- Weak: a family gets no child prices and no age limits. Every tour line says so and points to ask_business.

## Not done
- A background job that reads which tours run on which days for the next 7 days. With it the first answer would
  have all free times and no "full" picks. This is the biggest gain left for plan_weekend.
- Opening times by hour for restaurants and sights, routes and travel times between two lines (only straight-line
  distance from the centre is given), a place to stay inside the plan, child prices.
- plan_weekend knows Rovaniemi only. local_conditions knows the ten Lapland places of aurora_outlook.
- get_there: with a date range, trains are shown for the first day only. No bus or train prices. No taxi prices.
- No events feed: none of Atlas's sources covers Finland. Visit Rovaniemi's event pages would need their own reader.

## The lead must decide
1. **Kiwi.com for the public.** The flight search uses Kiwi.com's public MCP server with no key, capped at 300 searches a
   day. Its answers are meant for assistants and carry Kiwi's own booking links. I found no written terms for use inside
   another connector. Keep it on, or ask Kiwi first? To turn it off: make `searchFlights` throw `KiwiStop` in
   `src/atlas/kiwi.ts`; the tool then answers "not checked" with trains and the bus.
2. **Live calendar reads.** One plan can use up to 6 of the site's 400 live reads a day (shared with check_availability
   and aurora_outlook). With the new limit of 20 plans a day per user, 4 heavy users could use it all. Raise the cap,
   lower the plan's reads (`MAX_CHECKS` in `src/atlas/plan.ts`), or build the background job above.
3. **Pass gate.** The three tools are free and outside pay1's pass gate. Should plan_weekend be a pass feature?
4. **Wikivoyage is share-alike (CC BY-SA 4.0).** Answers quote shortened guide text with credit and a link. Text we adapt
   from it stays under the same licence. Fine for a connector answer, to keep in mind for anything printed or sold.
5. **MET Norway asks for a contact in the User-Agent.** I send `findland.app/0.1 (https://findland.app; ...)`, the site
   address and no email. If the team has a public contact address, put it in `UA` in `src/atlas/net.ts`.
6. **No variable to set on Vercel.** Optional for local work without a network: `ATLAS_FAKE=1`.

## Definition of done
1. `pnpm check` green: yes, on each ship. 2. Run for real: yes, locally and on the live site (outputs above).
3. Shipped to main and the live URL loads: yes; plan_weekend's last small ship is not verified live (see above).
4. Nothing is faked. Where a fact was not checked the answer says "not checked".
