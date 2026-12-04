owner: Patrick's agent (atlas1)
status: doing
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

## Result
(filled after each ship)
