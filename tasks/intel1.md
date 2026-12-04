owner: Patrick's agent (intel1)
status: doing
folders: src/intel (new), scripts/intel (new), src/app/api/intel (new), data/towns/rovaniemi.intel.json (new), data/intel (new), src/app/api/mcp (one small block in tools.ts, one tool in route.ts, one line in get_door), src/doors/card/door-card.tsx (one line), tasks/intel1.md, tasks/NOTE-for-mcp-server-intel1.md
on the demo path: the public connector (strangers on the train ask what other travellers learned)

## What
Travel intelligence for Rovaniemi: what real travellers learned, read once from public pages through Keenable,
kept as short tips in our own words with the source, the date and a count of sources. A tool `local_tips` on
/api/mcp that answers from memory with no model call, and a "travellers say" block on get_door and the business card.

## Result so far (4 December, times UTC)

### Shipped
1. `ec401d4` (09:01): the tool `local_tips(question, business, topic)` on /api/mcp, `travellersSay` on get_door,
   the block on the business card, `GET /api/intel`, the data file with 3,110 tips, the build scripts.
2. This ship: the note for Ioan, this report, the comparison of the two extractors, the live question script.

### The data in numbers (first build, data/intel/report.json)
| | |
|---|---|
| Pages found by search | 1,674 |
| Pages read | 500 (0 could not be read) |
| Pages that gave tips | 442: 184 guides, 111 trip report blogs, 77 review pages, 59 forum threads, 10 news, 1 other |
| Languages of those pages | English 408, Italian 16, French 8, Spanish 5, Finnish 3, German 1, Norwegian 1 |
| Separate sites | 165 |
| Tips the model wrote | 4,197 |
| **Tips kept** | **3,110** |
| Kept tips that 2 or more separate sites say | 115 |
| Tips about a named business | 1,249, across 208 businesses, 88 of them tied to a Findland profile |
| Tips with no date on the page | shown as "The page shows no date, so this may be old" |

Dropped, and why:
| Reason | Tips |
|---|---|
| Nine words in a row are also on the page: not our own words | 448 |
| The page is a business describing its own product | 369 |
| Same tip already kept from another page (joined, the page counts as a source) | 231 |
| Serious claim about a named business with only one independent site | 17 |
| Names or describes a person | 3 |
| Said twice on the same page | 2 |

Serious claims about a named business kept under the two site rule: 0. All 17 had one site only, so none is shown.

Calls used for the first build: Keenable 157 searches and 25 fetches of 20 pages (182 requests, 0 refused).
OpenAI 514 calls, 1.62 million tokens in, 0.66 million out, $0.49.

### How it is built (scripts/intel, run in this order)
1. `collect.mts`: 157 searches by topic (19 topics, English first, then Reddit, then Finnish, German, French,
   Spanish, Italian) and 150 by operator name. Realtime search, 20 results each. Skipped: the businesses' own
   sites (their pages are marketing), social networks, booking sites, sites behind a login or a paywall.
   Pages are read with Keenable fetch, 20 a request. The page text stays in a cache folder outside the
   repository (`~/.cache/findland-intel`). It is never committed and never served.
2. `extract.mts`: one call per page to OpenAI `gpt-6-luna` on the Responses API with a strict JSON schema.
   Usernames, handles and email addresses are removed from the text before it is sent. The model writes each
   tip in its own words with topic, business, feeling, a harm mark, the date of the experience and search words.
3. `build.mts`: checks in code (own words, no person, length, one quote under 20 words per page and only if
   it is on the page word for word), ties business names to Findland profiles, joins the same tip from
   several pages (embeddings, cosine 0.86 or more, same business, same feeling), applies the two site rule
   to serious claims, works out the four nearest tips of each tip, writes the data file and the report.
4. `ask.mts` asks 20 visitor questions (add `--live https://findland.app` for the live connector),
   `compare.mts` runs both extractors on the same 50 pages, `call.mts` calls one tool.

### Rate limit, in step with kn1's setting
tasks/kn1.md: the organisation has 10 Keenable requests a second, shared with the live app, through the
gate in src/keenable/limit.ts. The intel scripts use that same gate at **3 a second** (`KEENABLE_RPS` in the
script, default 3). 415 requests so far today (307 searches, 108 fetches of 20 pages), 0 refused.

### OpenAI: model, cost, cap
- Docs read on 4 December: https://developers.openai.com/api/docs/models (smallest and cheapest text model:
  `gpt-6-luna`, $0.10 in and $0.50 out per million tokens) and
  https://developers.openai.com/api/docs/guides/structured-outputs (POST /v1/responses with
  `text.format: { type: "json_schema", strict: true }`). The key lists the model on /v1/models.
- One setting: `INTEL_MODEL` in scripts/intel/lib.mts (default `gpt-6-luna`). Embeddings for joining:
  `INTEL_EMBED_MODEL` (default `text-embedding-3-small`, 512 numbers per tip).
- Hard cap per day in code: 8,000 calls or $5, whichever comes first (`INTEL_OPENAI_MAX_CALLS`,
  `INTEL_OPENAI_MAX_USD`). The run stops when it is reached.
- OpenAI is used only by the build scripts on this machine. The live site makes no OpenAI call for this
  feature, so no variable is needed on Vercel.

### Why OpenAI and not Keenable's own extraction (measured on the same 50 pages, data/intel/compare.json)
| | OpenAI gpt-6-luna, 1 page a call | Keenable fetch with schema, 20 pages a call |
|---|---|---|
| Pages answered | 50 of 50 | 49 of 50 |
| Tips | 442 (8.8 a page) | 379 (7.7 a page) |
| Tips with a number in them | 52 % | 35 % |
| Tips about a named business | 45 % | 36 % |
| Nine words in a row copied from the page | 54 (12 %) | 32 (8 %) |
| Names a person, too long, topic outside the list | 0, 0, 0 | 0, 0, 0 |
| Time for 50 pages | 50 s at 8 calls at a time | 45 s in 3 requests |
| Cost | $0.049 | 50 Keenable credits |

Choice: OpenAI. It gives more tips and clearly more with a price, a time or a distance in them, which is what
a visitor needs. It takes a full instruction text (the rules on persons, on serious claims and on quotes), and
we remove usernames before the text leaves. Keenable's extraction is close, copies a little less and needs
only 3 requests: it is a good second choice if the OpenAI key goes away. Copied tips are dropped by the
check in code either way.

### Retrieval (src/intel/tips.ts)
- The data file is loaded with the code. The index (words to tips, with weights) is built once when the
  module loads: 0.3 to 0.4 s on this machine for 3,110 tips.
- A lookup is keyword scoring (BM25 over the tip, its search words, the business name and the topic), a
  lift for the topic the question names (word lists in six languages), for tips several sites say, for newer
  tips and for first hand pages (threads, trip reports, reviews), then neighbours by meaning. The neighbours
  come from embeddings worked out at build time, so the live lookup makes no model call and no network call.
- No two tips that say nearly the same, at most three from one site, 5 to 8 tips.
- When the tips share little with the question the answer says `thin` and why. When they share almost
  nothing it gives no tips at all.
- Embedding the question live was not built: that is a model call on the hot path, which the task rules out.

### Checks run
- `pnpm check`: green inside the ship of ec401d4.
- `pnpm dlx tsx scripts/intel/ask.mts`: 20 questions, median 2 to 3 ms a lookup, slowest 8 ms, on this machine.
- Live, `pnpm dlx tsx scripts/intel/ask.mts --live https://findland.app` after the deploy: 20 of 20 answered,
  **median 168 ms end to end, lookup on the server 1 to 27 ms**, slowest 937 ms (a cold start).
- Live, `GET https://findland.app/api/intel`: `{"tips":3110,"businesses":208,...}`.
- Live, `GET https://findland.app/api/intel?doorId=door-apukkaresort-fi`: the block with 19 sites, praise,
  warnings and tips, each with links and dates.
- The card block: the card is on the team pages (/earnings, /claim), which ask for the stage key. I do not
  have the key and did not go around it, so the block on the card is **not looked at in a browser yet**.
  The address it reads (/api/intel?doorId=) is checked live. Lead: please open one card and look.

### The 20 questions on the live connector (first two tips of each answer)
**1. Is a husky safari worth the money and how long is the ride really?**
284 ms from this machine, 6.1 ms lookup on the server, 8 tips.
- [praise] One family found the husky meet-and-greet and sled ride worth the money.
  (1 site, about 2 years ago, https://tripadvisor.co.uk/Attraction_Review-g189922-d591471-Reviews-Santa_Claus_Village-Rovaniemi_Lapland.html)
- [warning, Apukka Resort] The tour costs $206 per person. The ride is gentle rather than fast, so it may not feel worth the price if you want a long or thrilling safari.
  (1 site, 3 months ago, https://rovaniemitrips.com/rovaniemi-apukka-reindeer-journey)

**2. Can I see the northern lights without paying for a tour?**
937 ms from this machine, 12.1 ms lookup on the server, 8 tips.
- [neutral] A small Northern Lights tour of about 10 people may be enough for beginners; the guide can take the group to viewing spots away from light pollution without paying for a private tour.
  (1 site, this month or last, https://qa.trip.com/moments/detail/rovaniemi-1049-158235393?locale=en-QA)
- [neutral] The travellers saw the northern lights twice by stepping outside their cabin or driving to an open lake, without paying for a group tour. Staying outside town reduces light pollution.
  (1 site, about 2 years ago, https://emilyembarks.com/things-to-do-in-rovaniemi-in-winter)

**3. How do I get from the airport to the city centre and what does it cost?**
155 ms from this machine, 4 ms lookup on the server, 8 tips.
- [neutral, SantaPark] SantaPark is about 2 kilometres from Rovaniemi Airport and 7 kilometres from the city centre. You can get there by local bus, taxi or car, and guest parking is free.
  (1 site, this month or last, https://banvoyage.com/winter/lapland/santapark)
- [neutral] Local bus 8 runs from Rovaniemi city to the village year-round. The village is 8 km north of the city centre and 3 km from the airport; Santa’s & Airport Express runs November to March.
  (4 sites, this month or last, https://banvoyage.com/winter/lapland/santa-claus-village , https://winter-tours.nl/en/lapland/santa-claus-village-rovaniemi , https://prettywildworld.com/santa-claus-village-rovaniemi)

**4. How to reach Santa Claus Village without a car**
160 ms from this machine, 3.6 ms lookup on the server, 8 tips.
- [neutral] You can manage without a car if you stay in Rovaniemi city centre or near Santa Claus Village: line 8 links them, and many safaris offer hotel pick-up. A car is more useful for cabins outside town or independent day trips.
  (1 site, 2 months ago, https://joinaino.com/blog/rovaniemi-without-a-car)
- [neutral, Santa Claus Village] Santa Claus Village is free to enter, and meeting Santa costs nothing; photographs cost about €40 and activities are charged separately.
  (7 sites, this month or last, https://banvoyage.com/winter/lapland/santa-claus-village , https://hostelworld.com/blog/europe/finland/rovaniemi , https://bridgesandballoons.com/santa-claus-village-lapland-rovaniemi)

**5. Is Santa Claus Village a tourist trap? How long should we spend there?**
203 ms from this machine, 3.4 ms lookup on the server, 8 tips.
- [warning, Santa Claus Village] The post calls Santa Claus Village a tourist trap but says it is still worth visiting; allow a few hours to one day for the main sights.
  (1 site, about a year ago, https://reddit.com/r/FinlandTourism/comments/1ph6x7s/lapland_travel_guide)
- [warning, Santa Claus Village] Santa Claus Village has many souvenir and retail shops, so it may feel more like a shopping area than a wilderness experience.
  (1 site, 3 months ago, https://trip.com/moments/detail/rovaniemi-1049-152427606)

**6. What should I wear at minus 20 and can I rent winter clothes?**
177 ms from this machine, 3.6 ms lookup on the server, 8 tips.
- [warning] December days have only a couple of hours of sunshine, and temperatures below minus 20 degrees are not unusual; prepare for serious Arctic cold and darkness.
  (1 site, 3 months ago, https://punto-e-via.com/post/vale-la-pena-andare-a-rovaniemi)
- [neutral, Wonderlapland] Dress very warmly: the visit is outdoors in potentially severe cold, and visitors have reported temperatures of minus 20 or minus 28 degrees Celsius.
  (1 site, 3 months ago, https://rovaniemitrips.com/rovaniemi-authentic-reindeer-farm-visit-short-sleigh-ride)

**7. Rovaniemi with a 4 year old: what works and what does not?**
172 ms from this machine, 3.7 ms lookup on the server, 8 tips.
- [praise, Keytours Vacations] A traveller with a 7-year-old said the guide made several stops without needing to travel very far, which worked well for their family.
  (1 site, 11 months ago, https://keytours.com/rovaniemi/sightseeings/small-group-northern-lights-hunt-%E2%80%93-100%25-money-back-+-photos/613/5557495p8/6000)
- [neutral] At most operators, drivers must be 17 or 18 or older; child passengers are generally at least 4 years old. Confirm age rules with the operator before booking.
  (1 site, 8 months ago, https://rovaniemi.tours/husky-safari-tours-guide)

**8. How far ahead do I need to book tours for Christmas week?**
174 ms from this machine, 5.8 ms lookup on the server, 8 tips.
- [neutral] December is Rovaniemi’s busiest and most expensive period. Book activities and accommodation at least 6–8 weeks ahead, especially for the week before Christmas.
  (3 sites, 3 months ago, https://rovaniemi-trip.com/guides/rovaniemi-month-by-month , https://hungrytravelfamily.com/blog/finland/best-time-to-visit-rovaniemi-month-by-month-from-locals , https://meganstarr.com/best-time-to-visit-rovaniemi)
- [neutral] For December and Christmas week, book activities 3–6 months ahead. Popular January and February tours need at least 4–8 weeks’ notice.
  (1 site, 5 months ago, https://hungrytravelfamily.com/blog/finland/is-rovaniemi-worth-visiting-in-2026)

**9. Is there enough snow in late November or early December?**
158 ms from this machine, 3.1 ms lookup on the server, 8 tips.
- [neutral] Snow is most reliable from January to March. It usually lasts from November until late April, but late November and early December can have little snow.
  (1 site, 2 months ago, https://rovaniemi.com/best-time-to-visit-rovaniemi)
- [neutral] Snow often starts in late November but is not guaranteed; accommodation can be 20–40% cheaper than at peak times. Choose late November only if you can be flexible about snow cover.
  (1 site, 5 months ago, https://hungrytravelfamily.com/blog/finland/how-expensive-is-a-trip-to-rovaniemi-real-costs-from-locals)

**10. Where can I eat well without spending a fortune?**
167 ms from this machine, 1.1 ms lookup on the server, 8 tips.
- [warning] The village cafés are described as overpriced and mediocre; the page recommends eating in Rovaniemi city centre instead.
  (1 site, 8 months ago, https://laplandtripplanner.com/santa-claus-village-rovaniemi)
- [warning] Village restaurants are described as pricey; consider eating in central Rovaniemi instead. A quieter café at the back of the village was praised for its hot chocolate.
  (1 site, 8 months ago, https://laponie-recits.com/village-pere-noel-rovaniemi)

**11. Is a glass igloo worth the price?**
168 ms from this machine, 3 ms lookup on the server, 8 tips.
- [neutral, Arctic SnowHotel & Glass Igloos] September is the lower-price glass-igloo season: the page lists the standard igloo at about 200€ and the family igloo at 391€. The snow hotel is not open then.
  (1 site, 3 months ago, https://laplandtripplanner.com/arctic-snowhotel-glass-igloos-rovaniemi)
- [neutral, Arctic SnowHotel & Glass Igloos] Sampled prices for the 33 m² family igloo were 391€ in September and 839€ in mid-March for two adults with breakfast. Prices change with dates and availability.
  (1 site, 3 months ago, https://laplandtripplanner.com/arctic-snowhotel-glass-igloos-rovaniemi)

**12. Do I need a driving licence for the snowmobile safari and what about damage costs?**
168 ms from this machine, 3.2 ms lookup on the server, 8 tips.
- [neutral] Snowmobile safaris cost about €120–€180 per person, and you need a driving licence to drive one yourself.
  (1 site, 2 months ago, https://adrianoboezio.it/destinazioni/quanto-costa-viaggio-lapponia)
- [neutral] A 2-hour snowmobile safari costs €100–€160 per snowmobile, often shared by two people. Drivers need a driving licence.
  (1 site, 6 months ago, https://hungrytravelfamily.com/blog/nordic/lapland-trip-cost-2026)

**13. Which reindeer farm do travellers recommend?**
163 ms from this machine, 2.2 ms lookup on the server, 8 tips.
- [neutral] One traveller said the reindeer farm was about 15 minutes by car from Rovaniemi city centre; the visit included feeding reindeer and hot drinks.
  (1 site, about 2 years ago, https://tripadvisor.ie/AttractionProductReview-g667560-d11462180-Lapland_Reindeer_Safari_From_Saariselka-Saariselka_Lapland.html)
- [praise, Lapland Safaris] A traveller reported snowmobiling for about 40 minutes before reaching a reindeer farm, where the group could warm up, hear stories and feed young reindeer.
  (1 site, 11 months ago, https://tripadvisor.com/Attraction_Review-g189922-d2284729-Reviews-Lapland_Safaris_Rovaniemi-Rovaniemi_Lapland.html)

**14. What disappointed people most in Rovaniemi?**
174 ms from this machine, 4.1 ms lookup on the server, 8 tips.
- [warning, Lapland Safaris] One Santa Claus Safari reindeer sleigh ride lasted about two minutes, which disappointed a traveller expecting a longer ride.
  (1 site, 11 months ago, https://tripadvisor.com/Attraction_Review-g189922-d2284729-Reviews-Lapland_Safaris_Rovaniemi-Rovaniemi_Lapland.html)
- [warning] Check the weather forecast about a week before departure before booking a Northern Lights tour; the post cautions that cloudy skies can make a tour disappointing.
  (1 site, this month or last, https://qa.trip.com/moments/detail/rovaniemi-1049-158235393?locale=en-QA)

**15. Is the night train from Helsinki a good idea?**
165 ms from this machine, 1.8 ms lookup on the server, 8 tips.
- [neutral, VR] The VR night train from Helsinki to Rovaniemi takes about 12 hours. In high season (December–March), book several weeks ahead.
  (1 site, 3 months ago, https://visiter-laponie.fr/pratique/se-deplacer-laponie-sans-voiture-train-bus)
- [neutral, VR] Buying VR train tickets early in the app can make fares much cheaper. A Helsinki–Rovaniemi night-train two-berth cabin is roughly €150–250.
  (1 site, 2 months ago, https://tonyplan.com/costs/finland)

**16. How much money do I need per day in Rovaniemi?**
164 ms from this machine, 4.7 ms lookup on the server, 8 tips.
- [neutral] Rovaniemi tap water is drinkable, so you can refill a bottle instead of buying water.
  (1 site, 3 months ago, https://reddit.com/r/FinlandTourism/comments/1whgzoe/rovaniemi_trip_help_pls)
- [neutral] For a cheaper meal, eat in central Rovaniemi before or after visiting; the village’s restaurants are described as more expensive than average.
  (1 site, 4 months ago, https://punto-e-via.com/post/santa-claus-village-rovaniemi)

**17. Are the husky farms ethical, how are the dogs treated?**
162 ms from this machine, 3.3 ms lookup on the server, 8 tips.
- [warning] A commenter urged visitors to check dogsled operators' animal-welfare practices before booking, expressing concern about dogs pulling tourist sleds repeatedly.
  (1 site, 4 months ago, https://reddit.com/r/FinlandTourism/comments/1vlsp62/thinking_of_doing_a_solo_trip_to_rovaniemi_but_i)
- [neutral] There is no single official Finnish welfare certificate for husky kennels. Ask about retired dogs, veterinary access and dog records rather than relying on a logo alone.
  (1 site, this month or last, https://huskysafarirovaniemi.com)

**18. What do travellers say? [business: Bearhill Husky]**
183 ms from this machine, 13.2 ms lookup on the server, 5 tips.
- [neutral, Bearhill Husky] A solo traveller on Bearhill Husky's Santa's Husky Rides should expect to share a sled with people outside their party.
  (1 site, 2 months ago, https://joinaino.com/blog/husky-vs-reindeer-safari)
- [neutral, Bearhill Huskies] A traveller said Bearhill Huskies picked them up from Santa Claus Village after they booked directly with the company.
  (1 site, 11 months ago, https://reddit.com/r/Rovaniemi/comments/1q9g2b9/husky_sledding_recommendations)

**19. Lohnt sich die Polarlichter Tour in Rovaniemi?**
158 ms from this machine, 5.4 ms lookup on the server, 8 tips.
- [neutral] The aurora season runs from late August to early April; September and March are generally the most active months.
  (2 sites, 3 months ago, https://penguintrampoline.com/blog/how-to-see-northern-lights-rovaniemi-lapland-finland , https://helsinki-escape.com/tours/rovaniemi-northern-lights-tour)
- [warning, Arctic Snow Hotel] The writer says the SnowHotel is too close to Rovaniemi for reliable northern lights viewing; consider a tour that can drive farther to find clear skies.
  (1 site, 5 months ago, https://lapland-adventure-guide.com/323937p6-review)

**20. Where is the best surfing beach in Rovaniemi?**
186 ms from this machine, 3.4 ms lookup on the server, 8 tips. Marked thin.
- [neutral] Ounasvaara and Arktikum beach are easy-to-reach aurora-viewing spots but can be crowded. Walk farther along the river bend for a quieter place; auroras may be visible just a couple of kilometres from the centre.
  (1 site, about a year ago, https://reddit.com/r/Finland/comments/1n446aa/short_trip_to_rovaniemi_in_januaryfebruary)
- [praise] March is a good-value winter visit: snow is still excellent, while accommodation prices are among the lowest since November. Activity prices stay about the same.
  (2 sites, 5 months ago, https://hungrytravelfamily.com/blog/finland/how-expensive-is-a-trip-to-rovaniemi-real-costs-from-locals , https://rovaniemi.tours/how-to-plan-a-trip)

lookups: 20, median 168.34 ms, slowest 936.83 ms

### For atlas1: how plan_weekend can use this
No network, no model, synchronous, 1 to 10 ms:

```ts
import { lookupTips, tipView, travellersSay } from "@/intel/tips";

// Two tips for a line of the plan, for example a husky tour with a 6 year old:
const { hits } = lookupTips({ question: "husky safari with a 6 year old", topic: "husky", limit: 2 });
const tips = hits.map((h) => tipView(h.tip, 1));
// each: { tip, feeling, business, sourceCount, newestDate, age, old, sources: [{ url, site, date, readAt }] }

// Tips about the operator on that line (doorId from the plan line, or its name):
const { hits: about } = lookupTips({ question: "what to know before booking", business: doorId, limit: 2 });

// Or the ready block for one business: praise, warnings, tips. Undefined when we hold nothing.
const block = travellersSay(doorId, operatorName);
```

Topics: husky, reindeer, aurora, snowmobile, santa_claus_village, ice_hotel, sauna, food, getting_around,
getting_there, what_to_wear, budget, children, scams_disappointments, booking_tips, crowds_best_time,
accommodation, other_activities, practical. Show `sources[0].url` and `age` next to every tip, and write
"travellers say" before it.

### Not done yet
- Growth past the first 500 pages: 1,593 more pages are read (searches for 150 operators by name included),
  extraction is running. The next ship carries them.
- The cloud browser was not used: Keenable read every page it was asked for except 7.
- Finnish, German, French, Spanish and Italian pages are few (34 of 442). More searches in those languages next.

### What the lead must decide
1. **Reddit and TripAdvisor.** Keenable returns their pages from its own index and we read them only there,
   never directly. reddit.com's robots file turns general crawlers away. We store no text from them, only
   our own short wording, a link and a date. Reddit gives 416 source links and TripAdvisor 162 in the first
   build. If you want them out, say so: it is one line in `collect.mts` and a rebuild.
2. **Guides written for search engines.** Many "guide" sites about Rovaniemi look machine written and repeat
   each other (rovaniemi.tours, lapland-adventure-guide.com and the like). They are marked `kind: guide` and
   first hand pages are ranked above them. Tell me if guides should count less, or be dropped.
3. **A public page for tips** (for example findland.app/tips) does not exist. The card with the block is
   behind the stage key. Say if strangers should see tips on the site too.
