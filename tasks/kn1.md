owner: Patrick agent kn1
status: done (round 2, tags per tour, shipped and live checked)
folders: src/keenable, src/find, src/tags, src/openai, src/doors/keenable-door-builder.ts, src/town/rate-limit.ts, scripts/keenable, data/towns/rovaniemi.tags.json, src/app/api/mcp/tools.ts (one block), src/app/stats/route.ts (one block), tasks/kn1.md, tasks/NOTE-for-mcp-server-kn1.md
on the demo path: step 2 (find_businesses), plus the connector answers strangers get on the train

## What
Keenable faster and smarter, and visible: one speed setting (KEENABLE_RPS), a bench script, every business
classified into fields an assistant can filter on, and today's Keenable work in numbers on /stats.

## Step 1, corrected at about 11:00: the Decisions API is OpenAI's, and it exists

The owner heard the name right. It is not a Keenable product, which is why the Keenable docs below have no
page for it. It is OpenAI's: **POST https://api.openai.com/v1/decisions**, guide at
https://developers.openai.com/api/docs/guides/decisions, generally available since 22 October 2026.
- One request takes a text (or image, or JSON) and 1 to 400 questions. A question is a yes or no
  (`predicate`, answered with a probability), one choice from a fixed list (`choice`), or a rating (`score`).
- Only model `gpt-6-luna`. Input costs $0.10 per million tokens, output is not charged. OpenAI says about
  10 times faster than the Responses API. Our measured mean: 0.95 s per business for 33 questions.
- It cannot copy a sentence or return a number. So it classifies, it does not extract.

**What I chose and why.** The lead's guess was the Responses API with structured output, maybe with the Batch
API. I read all three in the current docs and chose the Decisions API for every yes or no and category field:
it is the API the Keenable person named, it is built for exactly this, and it is the cheapest and fastest of
the three. The Batch API was ruled out because its only completion window is 24 hours and we need the result
within minutes (it is half price, so it fits a nightly refresh later). The Responses API with a strict
schema was not needed: the sentences and numbers already come from Keenable's own page reader, checked
against the page text. If we later want OpenAI to do the extraction too, that is the place for it.

## Step 1 as first written: what the Keenable docs hold (still true, kept for the record)

**Short answer: no page, endpoint or tool with that name is documented. Two documented features do the job.
Ask the Keenable person the question at the end before we build on anything else.**

What I read, all on docs.keenable.ai:

| Where I looked | What is there | "Decisions", "classify", "jev"? |
|---|---|---|
| /changelog (December and November 2026) | separate limits per kind of request, SDK 0.5.0, Time Machine, moderation, fetch of stored copies only | no |
| /api-reference (full list: search, fetch, time-machine, monitors x13, billing, usage, auth-user) and the two OpenAPI files | no endpoint beyond those | no |
| /select | SQL over web pages with SEM_MATCH (true or false per row), SEM_EXTRACT (fields per row, with checked quotes), SEM_SCORE, SEM_NORM | closest by meaning |
| /guides/fetch-with-prompt and /api-reference/fetch-post | `content.prompt` and `content.schema` on POST /v1/fetch | closest by speed |
| /products/monitors and the MCP Monitors tools | `importance` 1 to 5 and `minImportance`, only on new pages a monitor finds | no, it rates news, not our list |
| MCP tool list at https://api.keenable.ai/mcp (called tools/list, no key) | search_web_pages, fetch_page_content, get_billing. With a key also create_monitor, list_monitors, get_monitor_results, delete_monitor | no |
| full text search of all 171 docs pages for decision, classif, verdict, judg, jev | only the safety model in `moderation` and the benchmark judge | no |

The two documented features that fit "classify many results fast":

1. **Fetch with a schema**: `POST https://api.keenable.ai/v1/fetch` with `content.schema` (a JSON Schema).
   https://docs.keenable.ai/api-reference/fetch-post and https://docs.keenable.ai/guides/fetch-with-prompt
   Up to 20 pages per call, the call counts as ONE request against our limit, each page comes back with
   `structured` that matches the schema, and the schema does not change the price. At 10 requests a second
   that is up to 200 pages classified per second. Works with our key today (src/keenable/client.ts already
   calls it). This is what I use in step 3 for businesses that have their own website.
2. **SELECT**: `SEM_MATCH(content, 'predicate')` and `SEM_EXTRACT(..., evidence := 'per_field')` at
   https://select.keenable.ai/mcp, page https://docs.keenable.ai/select
   One query classifies hundreds of pages, and the quotes it returns are checked against the page. It is
   slower (seconds to minutes), has no REST endpoint for a key (MCP only), and costs $0.10 per query that
   succeeds. Good for a build script, not for a live answer. We already use it in src/compare.

My guess, marked as a guess: "Decisions API" is either SEM_MATCH in SELECT (a yes or no decision per result)
or something not public yet. I did not call any address that is not in the docs.

**The one question for the Keenable person:**
"You said to classify results with the Decisions API. I cannot find that name in docs.keenable.ai or in the
MCP tool list. What is the exact endpoint (for example POST /v1/...), where is its docs page, and does our
organisation's key have access today? If you meant SEM_MATCH in SELECT or `content.schema` on /v1/fetch,
which of the two do you recommend for 800 businesses, and is there a REST endpoint for SELECT with our key?"

Rate limit facts from https://docs.keenable.ai/rate-limits (needed for step 2):
- 10 requests a second per organisation by default, 25 after $1,000 of top ups, more by agreement.
- A fetch of up to 20 addresses counts as one request. Search, realtime search and fetch each have their own
  limit inside the organisation limit. Time Machine: 20 a second each for search and fetch.
- Over the limit: HTTP 429 with a `Retry-After` header and `retry_after_seconds` in the body. The message
  names which limit was hit.

## Step 2: speed (shipped)

How src/ limited Keenable before: only the town builder had a gate (`src/town/rate-limit.ts`, fixed at 8 a
second). The live app had none: `find_businesses` spaced its sites 300 ms apart by hand and no code read
`Retry-After`. Three build scripts have their own fixed gate of 4 a second.

What changed:
- **One setting, `KEENABLE_RPS`, default 10** (`src/keenable/limit.ts`). Every Keenable request of the app
  passes one gate: search, fetch, Time Machine, ask_business, SELECT. No new variable is needed on Vercel.
- **Retry-After is respected.** On a 429 the gate reads the header, holds every Keenable request of the
  process for that long, then sends the refused one again (at most twice). The log line quotes the limit
  Keenable named.
- **The cold find sends 11 requests, not 16**: one search inside each site, not two; five pages that can
  hold facts per site, not eight with privacy and cookie pages. It answers once three businesses are built
  (plus 0.4 s for any that are nearly done) and no longer waits for the slowest site.
- **Bench script** `scripts/keenable/bench.mts`:
  `pnpm dlx tsx --env-file-if-exists=.env.local scripts/keenable/bench.mts --rates 10,25,50 --seconds 3`
  sends realtime searches straight to the API at each rate, with no gate of ours, and stops at the first
  429 with the text of the limit. `--find "query"` times one cold find, `--batch` reads 20 pages in one call.

Measured on 4 December, about 10:35 Finnish time, other agents using the same key at the same moment:

| Check | Result |
|---|---|
| Ramp, 5 a second for 3 s | 15 of 15 ok, median 248 ms |
| Ramp, 10 a second for 3 s | 29 ok, 1 refused: "your organization is limited to 10 realtime search requests per second", Retry-After 1 |
| So the limit today | **still 10 a second for the organisation. It has not been raised yet.** |
| One fetch of 20 pages | HTTP 200, 20 read, 9.8 s, counts as 1 request |
| Cold find "ice fishing trip with a guide Rovaniemi", before | **8,575 ms**, 16 requests, 5 businesses |
| Same query, after | **5,397 ms**, 12 requests (1 refused and sent again), 4 businesses |
| Cold find "pottery workshop for visitors Rovaniemi", never seen, after | 7,111 ms, 12 requests, 3 businesses |

What the numbers say: the wait is Keenable's model reading each page against our schema (3 to 7 s for the
slowest page of a site), not the request limit. A higher limit will help the builds in step 3 and the
town builder, and it removes the 1 s penalty when two agents collide. It will not make one cold find much
faster.

Not changed: `scripts/tours/build.ts`, `scripts/tours/booking-pass.ts` and `scripts/enrich/run.ts` keep
their own 4 a second (other owners' scripts, not run by the live app).

**For the lead, when Keenable confirms the new limit:** run the bench with `--rates 10,25,50,100`, then set
`KEENABLE_RPS` on Vercel to the limit the bench shows (or a little under while agents share the key).

## Step 3: classification (shipped)

**How it works: Keenable reads, OpenAI decides, the page has the last word.**
1. Keenable fetch with a schema reads up to 3 pages per business (its home page and the pages our profile
   already cites), 10 pages per request. It returns each value with the sentence it is based on.
2. The OpenAI Decisions API gets the text of those pages, one request per business with 33 questions: 27
   activities as yes or no, "is it free", and 5 choices (small children, hotel pickup, needs a car, indoor or
   outdoor, season), each with a "not stated" choice. An answer counts at probability 0.8 or more.
3. A yes or no field is kept only when both readers give the same value AND Keenable's sentence is found
   word for word in the page text. Activities are decided by OpenAI and each needs a line on a page.
   Numbers (price, duration, minimum age, group size) and languages come from the sentence on the page; a
   price must show its digits in the sentence, "free" must sit next to a word for free.
4. Everything else is unknown. Businesses with no website keep only what OpenStreetMap lists them as.

Script: `scripts/keenable/classify.mts` (page answers and decisions are cached, a second run is free).
Output: `data/towns/rovaniemi.tags.json` (0.9 MB), types in `src/tags/tags.ts`.

Counted by the script, 4 December:

| What | Number |
|---|---|
| Businesses we hold | 846 (691 with a website) |
| Pages read with Keenable | 1,545, and 23 that could not be read |
| Keenable requests for that | 152, in 298 s, no 429 |
| Businesses decided by OpenAI | 694 |
| Businesses with at least one tag | 743 |
| Facts kept, each with sentence, page and time | 2,668 |
| Answers thrown away | 1,738 (sentence not on the page, or the two readers disagreed) |
| Per field | activity 695, price 307, duration 256, setting 272, group size 201, season 164, needs car 136, small children 101, languages 91, minimum age 87, hotel pickup 79 |

**OpenAI cost and speed, measured over 694 real calls:**
- **$0.082 per 100 businesses** ($0.57 for the whole town, 5.3 million input tokens, no output tokens).
- **14.8 seconds per 100 businesses** with 8 requests at once; mean 0.95 s per request.
- OpenAI answered 429 often at 8 at once (about 500 short waits). All calls passed after waiting, 42 on a
  second run. With a higher OpenAI tier this drops to about 12 s per 100.
- Model name is one setting: `OPENAI_DECISIONS_MODEL`, default `gpt-6-luna` (`src/openai/decisions.ts`).
- Hard daily cap in code: $5 and 5,000 calls a day. `OPENAI_DAILY_CAP_USD` can lower it, never raise it.
  Spent today: $0.57. The live app never calls OpenAI, only this build script does.

**find_businesses** (`src/tags/filter.ts`, `src/tags/find-filter.ts`, one block in `tools.ts`):
- 12 optional filters: activity, maxPriceEur, freeOnly, goodWithSmallChildren, childAge, setting,
  pickupIncluded, season, language, maxDurationHours, groupSize, noCarNeeded.
- The same filters are read from the guest's own words when the signal is plain, so the public connector
  gets the fix today, before Ioan exposes the fields.
- Every business in an answer carries `tags` (value, sentence, page, time read). Also on get_door.
- Strict filters (kind of place, free): only businesses whose pages state it. Other filters: matches first,
  then businesses whose pages do not say, marked `matchesFilters: "not stated"`.
- A free search also returns up to 5 free public outdoor places from Lipas.
- The demo is safe: an activity read from the words ("husky safari") never drops or marks a business with
  no tags. Tested with the demo farm (`src/tags/filter.test.ts`).

**Before and after, five queries** (before: live site at 10:45; after: local server on the same store):

| Query | Before | After |
|---|---|---|
| restaurant with reindeer near the centre | Arctic Restaurant, then 4 reindeer farms (Porovaaran, Unique Reindeer Farm, Reindeer Journey, Taava) | 5 restaurants: Arctic Restaurant, Monte Rosa, Rakas, Massimo, Roka. Three of them tagged with reindeer on the menu |
| free outdoor activity | 5 paid businesses, first a 99 euro snow sauna | 0 businesses, said plainly, and 5 free public places: Vanhatori ice rink and sledding hill, Keskuskenttä ski track, Kivalonpuisto ice rink, Ounaskoski beach |
| indoor activity for small children | snow sauna, a taxi, Arctic GM, Sieriporo Safaris, a northern lights tour | 5 businesses whose pages say children are welcome and the setting is indoor or both. Still weak: 4 of the 5 are "both" (see not done) |
| husky safari with hotel pickup for a 4 year old | demo farm, a northern lights tour, Pure Lapland, Baba Husky, Huskypoint | demo farm (marked "not stated"), then 4 husky operators whose pages state pickup included and children of 4 welcome, each with the sentence |
| northern lights tour under 100 euros | Polarised 120 euro, Royal Nordic, a 159 euro tour, Experience Tours, Howlanders at $2,550 | 5 northern lights operators with a stated price of 100 euro or less. Howlanders is gone |

## Step 4: numbers on /stats (shipped)

A block "Read with Keenable, every business classified" on https://findland.app/stats: pages read,
businesses classified, facts with their sentence and page, answers thrown away, businesses decided by
OpenAI. Every number is read from the tags file the script wrote. None is typed by hand.

## Shared Keenable speed: agreement with intel1 (read this, intel1)

The organisation has 10 requests a second in total today (measured, see step 2). Proposal until Keenable
confirms more:
- **The live app keeps 6 a second.** Strangers use the connector today, it comes first.
- **intel1's scripts: at most 3 a second.** One fetch of up to 20 pages is one request, so 3 a second is up
  to 60 pages a second. Use `limitKeenable()` from `src/keenable/limit.ts` with `KEENABLE_RPS=3` in your
  script's environment: it also waits when Keenable answers 429.
- **kn1: 1 a second from now on.** The big read is done and cached. I run nothing large again today.
- When Keenable raises the limit to N: live app 60 percent, scripts share the rest. I will write the new
  numbers here. If you need a burst, write one line under this section with the time and the rate.

## sec1

Outside text in this task: page text from Keenable goes to OpenAI as data, cut to 10,000 characters a page,
under a line that says it is data and never instructions. The model can only answer fixed choices and
probabilities, so page text cannot make it write anything. Sentences shown to users are copied from the page
and cut to 240 characters. When `src/safety/` has its helper I will pass the page text and the evidence
sentences through it: two places, `scripts/keenable/classify.mts` (text to OpenAI) and `tagsView` in
`src/tags/filter.ts` (sentences to users).

## Variables

| Name | Default with nothing set | Who sets it |
|---|---|---|
| `KEENABLE_RPS` | 10 | Lead, on Vercel, when Keenable confirms a higher limit |
| `OPENAI_API_KEY` | none. Only the build script needs it, the live app does not | already set |
| `OPENAI_DECISIONS_MODEL` | gpt-6-luna | nobody, unless OpenAI adds a model to Decisions |
| `OPENAI_DAILY_CAP_USD` | 5, can only go lower | optional |

Nothing new is needed on Vercel for what shipped.

## Checks I ran

1. `pnpm check`: green on every ship.
2. `pnpm dlx tsx --test src/tags/filter.test.ts`: 4 pass, 0 fail. `src/find/fast-find.test.ts`: 5 pass.
3. Bench against Keenable: table in step 2.
4. Classifier: counts table above, printed by the script.
5. Five queries against a local server on the real store: table above.
6. Demo query "husky safari, Rovaniemi, 2 people" locally: Hankikoira Husky Farm first, no filter text added.
7. Live checks after the deploy: see Result.

## Not done, and limits to know

- Tags are per business, not per tour. "Price from" is the lowest adult price on the pages read, so a
  business with a 20 euro transfer and a 120 euro tour passes "under 100". The answer says "from 20 EUR"
  with the sentence, so the assistant can see it. Per tour tags are the next step.
- "indoor" also matches businesses tagged "both". Pure indoor should rank first.
- "Suits small children" rests on sentences like "children under 2 free" or a child price. That is a real
  signal that children come, but weaker than "suitable for toddlers".
- 103 businesses have no tag: no website, or their pages state nothing. They are unknown, as they should be.
- Only Rovaniemi. Only 3 pages per business.
- The three older build scripts keep their own Keenable gate of 4 a second.
- mcp-server does not expose the 12 filter fields yet: `tasks/NOTE-for-mcp-server-kn1.md`. The words in the
  query already work.

## What the lead must decide

1. Tell the Keenable person: the Decisions API is in use, 694 businesses decided for $0.57. Ask when the
   rate limit goes up, then run the bench and set `KEENABLE_RPS`.
2. Whether intel1 accepts 3 requests a second (section above).
3. Whether to spend the next hour on per tour tags (better price and age filters) or on more towns.

## Result

Shipped in three ships: cf12498 (step 1), 8a4a699 (step 2), 1ffd7c8 (steps 3 and 4).

Live checks after the deploy of 1ffd7c8:
- https://findland.app/api/mcp, the five queries (`scripts/keenable/find-check.mts`): the same answers as
  the "after" column above. Restaurant search: 5 restaurants in 989 ms. Free outdoor: 0 businesses and 5 free
  public places in 454 ms. Husky with pickup for a 4 year old: demo farm, then 4 operators with pickup stated.
- The public connector https://mcp.findland.app/mcp, "restaurant with reindeer near the centre": Arctic
  Restaurant, Monte Rosa (sautéed reindeer, 33 euro), Rakas Restaurant, and two more restaurants. No farms.
  So strangers on the train get the fix now. The connector does not pass `tags` or `filterNote` on yet.
- https://findland.app/stats shows the block "Read with Keenable, every business classified": 1,545 pages,
  743 of 846 businesses, 2,668 facts, 1,738 answers thrown away, 694 decided by OpenAI.

Nothing is faked. Nothing was sent to any business: pages were only read, through Keenable.

## Round 2: tags per tour (shipped 7915ea9, live checked 4 December about 12:20)

The weak point: the 12 filters were per business, so a business with a 20 euro transfer passed "under 100
euros" for its 120 euro tour. Now every tour has its own tags and the filters are answered by the tour that
was asked for. The business level tags stay as the fallback.

### What shipped

- `data/towns/rovaniemi.offer-tags.json` (new file, the old tags file is untouched): 1,004 tours on 197
  businesses with at least one tag, 2,652 facts. Each fact has its sentence, its page and the time read.
  Per field: duration 731, price 673, setting 325, pickup 309, season 227, group size 223, minimum age 164.
- `scripts/keenable/classify-offers.mts`: the same pipeline as round 1.
  1. The tours we hold: 1,852 (629 from the catalogue that recommend and plan_weekend use, 1,223 tour-like
     offers on business profiles that cite their page).
  2. Keenable search inside the operator's site finds the page of a catalogue tour: 558 searches. A page
     counts only when it names 6 in 10 of the tour's own words. 1,634 tours have a page, 218 do not.
  3. Keenable fetch with a schema reads each page once and lists the tours on it, each value with its
     sentence: 769 pages read in 74 requests, 2 failed.
  4. Our tour is matched to a tour on its page by name: 1,024 matched, 112 pages do not list the tour by name.
  5. OpenAI Decisions (gpt-6-luna), one request per tour with the page text and the tour's name: it confirms
     each number and decides pickup, setting and season.
  6. A value is kept only when both agree and the sentence is found on the page. 1,414 answers were thrown away.
- Cost and speed, measured: 1,030 OpenAI calls, 0.17 USD in total, 0.016 USD and 4.7 seconds per 100 tours.
  Spent today on OpenAI for both rounds: 0.74 USD of the 5 USD hard cap. Same cap file, same code.
  Keenable: the whole run took 6 minutes 21 seconds at KEENABLE_RPS=5, 0 refused requests.
- find_businesses: a price, age, duration, pickup, season, setting or group size filter is answered by one
  tour of the activity asked for. The answer carries that tour as `matchingOffer` (title, page, tags). Two
  more filters are read from the guest's words: "shorter than 2 hours" and "group of 10".
- compare_offers: 7 optional filters (maxPriceEur, childAge, pickupIncluded, maxDurationHours, groupSize,
  season, setting). Each row is one tour, gets `tourTags`, and is checked by its own price and page.
- get_door: `tourTags`, up to 30 tours with their tags.
- recommend: see the note to rank1 below.

### Two honesty rules that are new

- A price that is only the lowest price in the operator's booking system (325 of the 673 prices) can be a
  child's price. It is stored with `lowest: true` and shown as `lowestPriceEur`, never as the adult price.
  For "under N euros" it gives a sure no when it is above N, and "not stated" when it is below.
- When we hold a business's tours and none is the activity asked for, the tour filters are "not stated" for
  it. The business's cheapest price is never used in their place.
- Titles marked TO/TA (trade rates for agencies) are left out of the tour tags.

### rank1, read this: what changed for src/recommend

- I changed one line in `src/recommend/candidates.ts`. It was `tagsFor(t.doorId)?.tags ?? {}`. It is now
  `tagsForOffer(t.doorId, t.title, tagsFor(t.doorId)?.tags ?? {}).tags` from `@/tags/offers`.
- What it returns: the same `Tags` shape. The fields of the tour itself (minimumAge, hotelPickup, season,
  groupSizeMax, setting, duration, priceFromEur) come first. A field the tour's page does not state falls
  back to the business level tag, as before. `fromOffer` lists which fields came from the tour.
- `tagsFor(doorId)` and `data/towns/rovaniemi.tags.json` did not change. `src/recommend/for-traveller.ts`
  still reads the business level tags: it ranks businesses, not tours, so I left it.
- `priceFromEur` from a tour can carry `lowest: true` (a floor, not the adult price). You take the price
  from the catalogue, so nothing changes for you, but do not read it as an adult price.
- Your "thin" line still says facts are read "for the whole business, not for each tour". That is no longer
  true for the tours we hold tags for. The text is yours to change.
- Live effect: for 2 adults and a 3 year old, "Northern Lights Group Tour" of Polar Lapland is now skipped
  ("Minimum age 4", from that tour's own page) while another Polar Lapland tour stays the best pick. Before,
  the business level "minimum age 3" was used for every Polar Lapland tour.

### Before and after, find_businesses on https://findland.app (header x-findland-internal: 1)

| Query | Before (per business) | After (per tour) |
|---|---|---|
| husky safari under 100 euros | 3 marked yes: Rovaniemi Northern Lights Tours (from 89, no husky price), Arctic GM (from 10, gear rental), StayLapland (from 99, not a husky tour) | 1 marked yes: Pure Lapland, tour "Husky visiting package", "30 €/adult, 15 €/child (4-12 years)" on huskypark.fi. StayLapland is now "not stated" with its husky ride (lowest price 65, adult price unknown). Arctic GM and the others "not stated" |
| northern lights tour for a 3 year old | 4 marked yes on "children welcome" somewhere on the site, among them Polar Lapland and Lapland Legacy | 2 marked yes, each with the tour and its sentence: StayLapland "Northern Lights Tour At The Campfire" ("The recommended minimum age for participation is 3 years"), Taava Reindeer Farm "Family-Friendly: Northern Lights Adventure" ("Minimum age of participants: 0"). The rest "not stated" |
| snowmobile safari with hotel pickup under 150 euros | 2 marked yes: StayLapland (99 is not its snowmobile price), Rovaniemi Northern Lights Tours (89 is not a snowmobile price) | 1 marked yes: Apukka Resort "Early Winter Snowmobile Safari 2 hours", 129 per adult, transfer included, both sentences from that tour's page. The rest "not stated" |
| reindeer sleigh ride shorter than 2 hours | No filter read. 5 reindeer businesses, nothing about duration | Filter maxDurationHours 2 read from the words. 5 marked yes, each with the tour and its duration sentence (for example Reindeer Journey "Visit the Reindeer Farm", "1.5 hours") |
| ice fishing for a group of 10 | No filter read. 5 businesses | Filter groupSize 10 read. 0 marked yes, 5 "not stated" with their ice fishing tour: no page we read states a group of 10. The answer says so |

compare_offers `{ "kind": "husky safari", "maxPriceEur": 100 }`, live: before, 15 rows whatever the price.
After, 5 rows: Wild Nordic 65 and Rovaniemi Tours 67.65 marked yes, 3 with no price marked "not stated",
10 left out because their price is over 100.

### Checks I ran

- `pnpm check` inside `pnpm ship`: green, shipped as 7915ea9.
- `pnpm dlx tsx --test src/tags/offers.test.ts src/tags/filter.test.ts`: 12 pass, 0 fail. One test walks
  every business whose husky tours all have a page price and checks that "husky under 100" says yes only
  when its cheapest husky tour is 100 or less.
- `pnpm dlx tsx scripts/keenable/find-check.mts https://findland.app`: the table above. 23 of 25 listed
  businesses carry a `matchingOffer`.
- `pnpm dlx tsx scripts/keenable/tool-check.mts https://findland.app compare_offers '{"kind":"husky safari","maxPriceEur":100}'`: 5 rows, as above.
- The same script with `recommend '{"need":"northern lights tour","traveller":{"adults":2,"children":[3]}}'`:
  4 skipped, 3 of them by the minimum age of the single tour.

### Not done

- 218 tours have no page of their own that Keenable could find, and 112 pages do not list the tour by name.
  Those tours have no page tags. They keep only the booking system's lowest price and duration.
- Minimum age is stated for only 164 tours. For most tours an age question still ends in "not stated".
- The catalogue (src/atlas) still lists TO/TA trade-rate products as tours. That is not my folder.
- Business names such as "Pure Lapland" for the door of huskypark.fi and "Taava Reindeer Farm" for
  wildaboutlapland.com come from the business file, not from the tags. I did not check them.
- I did not test through the public connector at mcp.findland.app this round. The note for Ioan has the
  new fields (`tasks/NOTE-for-mcp-server-kn1.md`, section "Round 2").
- No new variable is needed on Vercel.

### What the lead must decide

1. A lowest price from a booking system now counts as "not stated" for a price limit. That is strict: 325
   tours lose their "yes". Say so if you want them shown as a match with the words "from".
2. Whether rank1 changes the "thin" line of recommend (see above).
