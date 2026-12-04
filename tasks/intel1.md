owner: Patrick's agent (intel1)
status: done
folders: src/intel (new), scripts/intel (new), src/app/api/intel (new), data/towns/rovaniemi.intel.json (new), data/intel (new), src/app/api/mcp (one small block in tools.ts, one tool in route.ts, one line in get_door), src/doors/card/door-card.tsx (one line), tasks/intel1.md, tasks/NOTE-for-mcp-server-intel1.md
on the demo path: the public connector (strangers on the train ask what other travellers learned)

## What
Travel intelligence for Rovaniemi: what real travellers learned, read once from public pages through Keenable,
kept as short tips in our own words with the source, the date and a count of sources. A tool `local_tips` on
/api/mcp that answers from memory with no model call, and a "travellers say" block on get_door and the business card.

## Result (4 December, times UTC)

**13,844 sourced tips from 2,393 public pages on 716 sites, about 778 businesses. A question is answered in
4 to 62 ms on the server, about 200 ms end to end. It is live on findland.app/api/mcp and on
mcp.findland.app/mcp.**

### Shipped (5 ships, all on main and live)
1. `ec401d4` (09:01): the tool `local_tips(question, business, topic)`, `travellersSay` on get_door, the block
   on the business card, `GET /api/intel`, the first 3,110 tips, the build scripts.
2. The note for Ioan, the first report, the comparison of the two extractors.
3. `e4d82d7`: 5,556 tips, kids and children match as one word, two topics in one question rank evenly.
4. `6ef664c`: 13,844 tips, the tighter rule for serious claims, tests for the data rules.
5. This report.

### The data in numbers (data/intel/report.json)
| | |
|---|---|
| Pages found by search | 4,142 |
| Pages read | 2,974 (19 more could not be read) |
| Pages that gave tips | 2,393: 815 guides, 596 review pages, 550 trip report blogs, 238 forum threads, 61 news, 133 other |
| Pages that gave none | 494 were a business describing its own product, 60 not about the Rovaniemi area, 24 with nothing useful |
| Languages of the pages used | English 1,890, Spanish 116, Finnish 97, French 95, Italian 91, German 88, others 16 |
| Separate sites | 716 |
| Tips the model wrote | 20,253 |
| **Tips kept** | **13,844** |
| Kept tips that 2 or more separate sites say | 630 |
| Tips about a named business | 6,785, across 778 businesses, 217 of them tied to a Findland profile |
| Tips with no date on the page | 2,473, each shown as "The page shows no date, so this may be old" |
| Tips per topic | getting around 1,555, booking 1,220, aurora 1,216, what to wear 1,127, other activities 957, food 872, budget 872, accommodation 845, best time and crowds 823, practical 727, children 644, Santa Claus Village 633, husky 621, snowmobile 432, reindeer 430, getting there 396, sauna 348, ice hotel 76, disappointments 50 |

Dropped, and why:
| Reason | Tips |
|---|---|
| The page is a business describing its own product | 2,603 |
| Same tip already kept from another page (joined, the page counts as a source) | 2,227 |
| Nine words in a row are also on the page: not our own words | 1,367 |
| Serious claim about a named business with only one independent site | 93 |
| Names or describes a person | 19 |
| Said twice on the same page | 11 |
| Serious claim that is not a traveller's own account (a worker, hearsay) | 3 |
| Too short or too long | 2 |

Serious claims about a named business shown under the two site rule: **0**. None of the 96 passed, so none is
shown. See "One thing I caught" below.

Calls used today: **Keenable 414 searches and 153 fetches of 20 pages (567 requests for 3,050 pages, 0
refused).** OpenAI 3,040 calls, 8.8 million tokens in, 3.2 million out, **$2.48**.

### How it is built (scripts/intel, run in this order)
1. `collect.mts`: 414 searches. 19 topics in English, the same on Reddit, the main topics in Finnish, German,
   French, Spanish and Italian, a second round on forums, guides, local news on closures and prices, and 150
   operators by name. Realtime search, 20 results each. Skipped: the businesses' own sites (their pages are
   marketing), social networks, booking sites, sites behind a login or a paywall. Pages are read with
   Keenable fetch, 20 a request. The page text stays in a cache folder outside the repository
   (`~/.cache/findland-intel`). It is never committed and never served.
2. `extract.mts`: one call per page to OpenAI `gpt-6-luna` on the Responses API with a strict JSON schema.
   Usernames, handles and email addresses are removed from the text before it is sent. The model writes each
   tip in its own words with topic, business, feeling, a harm mark, the date of the experience and search words.
3. `build.mts`: checks in code (own words, no person, length, one quote under 20 words per page and only if
   it is on the page word for word), ties business names to Findland profiles, joins the same tip from
   several pages (embeddings, cosine 0.86 or more, same business, same feeling), applies the two site rule
   to serious claims, works out the four nearest tips of each tip, writes the data file and the report.
4. `ask.mts` asks 20 visitor questions (add `--live https://findland.app` for the live connector),
   `compare.mts` runs both extractors on the same 50 pages, `call.mts` calls one tool, `limits.mts` prints
   the OpenAI rate limit.

A source is a site, not a page: two pages of one site count once, and tripadvisor.co.uk and tripadvisor.ie
are one site. All of Reddit counts as one site, so two threads never make a claim "independent".

### One thing I caught before it shipped
The third build let one serious claim through: a worker's allegation about one tour company on two Reddit
threads, joined with an unrelated complaint on TripAdvisor. It never went live (the two builds that were live
had zero). The rule is now: the same kind of harm, said in nearly the same way (cosine 0.75 or more), on two
separate sites, and from a traveller's own account. A claim by a worker or from hearsay is never shown.
A list of strong words (injury, scam, fraud, mistreat and the like) marks a claim as serious when the model
did not. `src/intel/intel.test.ts` checks the shipped file for this.

### Rate limit, in step with kn1's setting
tasks/kn1.md: the organisation has 10 Keenable requests a second, shared with the live app, through the
gate in src/keenable/limit.ts. The intel scripts use that same gate at **3 a second** (`KEENABLE_RPS` in the
script, default 3). 567 requests today, 0 refused. I did not write into tasks/kn1.md, to keep out of kn1's file.

### OpenAI: model, cost, cap
- Docs read on 4 December: https://developers.openai.com/api/docs/models (smallest and cheapest text model:
  `gpt-6-luna`, $0.10 in and $0.50 out per million tokens) and
  https://developers.openai.com/api/docs/guides/structured-outputs (POST /v1/responses with
  `text.format: { type: "json_schema", strict: true }`). The key lists the model on /v1/models.
- One setting: `INTEL_MODEL` in scripts/intel/lib.mts (default `gpt-6-luna`). Embeddings for joining:
  `INTEL_EMBED_MODEL` (default `text-embedding-3-small`, 512 numbers per tip).
- Hard cap per day in code: 8,000 calls or $5, whichever comes first (`INTEL_OPENAI_MAX_CALLS`,
  `INTEL_OPENAI_MAX_USD`). The run stops when it is reached. Today: 3,040 calls, $2.48.
- Batches: one page per call, up to 20 calls at a time. The limit on the key is 2 million tokens a minute.
  OpenAI's Batch API answers within 24 hours, too slow for today.
- OpenAI is used only by the build scripts on this machine. The live site makes no OpenAI call for this
  feature, so **no variable is needed on Vercel**.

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
- The data file (10.8 MB) is loaded with the code. The index (words to tips, with weights) is built once
  when the module loads: 0.85 s on this machine for 13,844 tips. That is paid once per cold start.
- A lookup is keyword scoring (BM25 over the tip, its search words, the business name and the topic), a
  lift for the topics the question names (word lists in six languages), for tips several sites say, for newer
  tips and for first hand pages (threads, trip reports, reviews), then neighbours by meaning. The neighbours
  come from embeddings worked out at build time, so the live lookup makes no model call and no network call.
- No two tips that say nearly the same, at most three from one site, 5 to 8 tips.
- When the tips share little with the question the answer says `thin` and why, and names the word we hold
  nothing on. When they share almost nothing it gives no tips at all.
- Embedding the question live was not built: that is a model call on the hot path, which the task rules out.

### Checks run
- `pnpm check`: green inside each of the ships.
- `pnpm dlx tsx --test src/intel/intel.test.ts`: 8 pass, 0 fail. Every tip has a source address and a read
  time, no usernames, handles or email addresses, at most one quote per page and under 20 words, a serious
  claim only with two sites, dates not in the future, a plain question gets 5 to 8 tips under 300 ms, a
  question we hold nothing on says so, a business filter gives only that business.
- A scan of all tips for a guide, host, driver or owner named by first name: 0 found.
- On this machine, `pnpm dlx tsx scripts/intel/ask.mts`: 20 questions, median 14 ms a lookup, slowest 41 ms.
- **Live, after the deploy of 6ef664c**, `pnpm dlx tsx scripts/intel/ask.mts --live https://findland.app`:
  20 of 20 answered, **median 200 ms end to end, lookup on the server 4 to 62 ms**, slowest 909 ms (the
  first call, a cold start).
- Live, `GET https://findland.app/api/intel`: `{"tips":13844,"businesses":778,...}`.
- Live, get_door for `door-apukkaresort-fi` on /api/mcp: HTTP 200, `travellersSay` with 48 sites.
- **Live on the public connector**, `local_tips` on https://mcp.findland.app/mcp (Ioan had it exposed
  already): HTTP 200 in 0.72 s, 8 tips from the 13,844, each with links and dates.
- The card block, looked at in a browser on a local server (/earnings/door-apukkaresort-fi): "Travellers say
  from 25 public sites, in our words. Opinions, not checked facts", six lines with their age and nine source
  links. On findland.app that page asks for the stage key, which I do not have and did not go around.
  Lead: please open one card on the live site and look.

### The 20 questions on the live connector (first two tips of each answer)
**1. Is a husky safari worth the money and how long is the ride really?**
909 ms from this machine, 38 ms lookup on the server, 8 tips.
- [praise] One family found the husky meet-and-greet and sled ride worth the money.
  (1 site, about 2 years ago, https://tripadvisor.co.uk/Attraction_Review-g189922-d591471-Reviews-Santa_Claus_Village-Rovaniemi_Lapland.html)
- [warning, Apukka Resort] The tour costs $206 per person. The ride is gentle rather than fast, so it may not feel worth the price if you want a long or thrilling safari.
  (1 site, 3 months ago, https://rovaniemitrips.com/rovaniemi-apukka-reindeer-journey)

**2. Can I see the northern lights without paying for a tour?**
369 ms from this machine, 22.3 ms lookup on the server, 8 tips.
- [neutral] You can see the Northern Lights for free from a clear, dark spot away from city lights; tours mainly add transport, guidance and hot drinks.
  (1 site, 2 months ago, https://gettripped.com/blog/finland-free-things-to-do)
- [neutral] Auroras may be visible from Rovaniemi city without paying for a tour. A guided aurora tour is listed at 79 € per person if you do not want to rely on the city sky.
  (1 site, 2 months ago, https://exprimeviajes.com/como-llegar-rovaniemi)

**3. How do I get from the airport to the city centre and what does it cost?**
200 ms from this machine, 21 ms lookup on the server, 8 tips.
- [neutral] Rovaniemi Airport is about 10 minutes from the city centre by taxi, usually costing €15–20. There is no train link, and buses are infrequent.
  (4 sites, this month or last, https://hungrytravelfamily.com/blog/it/finland-it/gita-di-un-giorno-rovaniemi-24-ore-lapponia , https://hungrytravelfamily.com/blog/finland/helsinki-to-rovaniemi-options , https://en.wikivoyage.org/wiki/w:Rovaniemi_Airport)
- [warning] Rovaniemi Airport is about a 10-minute drive from the city centre; the page estimates a taxi at approximately €35 one way.
  (1 site, 5 months ago, https://theflainstravel.com/rovaniemi-itinerary-winter)

**4. How to reach Santa Claus Village without a car**
200 ms from this machine, 20.7 ms lookup on the server, 8 tips.
- [neutral] You can reach Santa Claus Village by bus, so a car is not essential for a visit; activity operators also pick up from the city centre.
  (2 sites, 4 months ago, https://borealpaths.fi/guide/rovaniemi-in-winter , https://rovaniemi.es/transporte-y-traslados)
- [neutral] You can manage without a car if you stay in Rovaniemi city centre or near Santa Claus Village: line 8 links them, and many safaris offer hotel pick-up. A car is more useful for cabins outside town or independent day trips.
  (2 sites, 2 months ago, https://joinaino.com/blog/rovaniemi-without-a-car , https://dovevado.net/viaggiare-in-lapponia)

**5. Is Santa Claus Village a tourist trap? How long should we spend there?**
203 ms from this machine, 23.8 ms lookup on the server, 8 tips.
- [warning, Santa Claus Village] The post calls Santa Claus Village a tourist trap but says it is still worth visiting; allow a few hours to one day for the main sights.
  (1 site, about a year ago, https://reddit.com/r/FinlandTourism/comments/1ph6x7s/lapland_travel_guide)
- [warning, Santa Claus Village] Santa Claus Village has many souvenir and retail shops, so it may feel more like a shopping area than a wilderness experience.
  (1 site, 3 months ago, https://trip.com/moments/detail/rovaniemi-1049-152427606)

**6. What should I wear at minus 20 and can I rent winter clothes?**
188 ms from this machine, 13 ms lookup on the server, 8 tips.
- [neutral] At around −20 °C, city winter clothes may not be warm enough. Bring thermal layers or rent a full arctic outfit, listed at 20–30 € per day.
  (1 site, 2 months ago, https://hungrytravelfamily.com/blog/fr/finland-fr/rovaniemi-hiver-vaut-le-detour-2027 , https://hungrytravelfamily.com/blog/it/finland-it/rovaniemi-inverno-vale-la-pena-2027)
- [warning] December days have only a couple of hours of sunshine, and temperatures below minus 20 degrees are not unusual; prepare for serious Arctic cold and darkness.
  (1 site, 3 months ago, https://punto-e-via.com/post/vale-la-pena-andare-a-rovaniemi)

**7. Rovaniemi with a 4 year old: what works and what does not?**
179 ms from this machine, 16 ms lookup on the server, 8 tips.
- [praise, Keytours Vacations] A traveller with a 7-year-old said the guide made several stops without needing to travel very far, which worked well for their family.
  (1 site, 11 months ago, https://keytours.com/rovaniemi/sightseeings/small-group-northern-lights-hunt-%E2%80%93-100%25-money-back-+-photos/613/5557495p8/6000)
- [warning] With small children, consider skipping a late aurora hunt: the tour can run until midnight, which may be tiring for a 4-year-old.
  (1 site, 2 months ago, https://hungrytravelfamily.com/blog/it/finland-it/2-giorni-a-rovaniemi-itinerario)

**8. How far ahead do I need to book tours for Christmas week?**
312 ms from this machine, 16 ms lookup on the server, 8 tips.
- [neutral] For December and Christmas week, book activities 3–6 months ahead. Popular January and February tours need at least 4–8 weeks’ notice.
  (1 site, 5 months ago, https://hungrytravelfamily.com/blog/finland/is-rovaniemi-worth-visiting-in-2026)
- [neutral] Christmas week, from 20 December to 6 January, is peak season; book popular activities several months ahead. November and early December are less crowded and easier to book.
  (1 site, this month or last, https://hungrytravelfamily.com/blog/es/finland-es/rovaniemi-con-ninos-actividades-familiares-laponia)

**9. Is there enough snow in late November or early December?**
165 ms from this machine, 10.3 ms lookup on the server, 8 tips.
- [neutral] Snow cover is uncertain in November: lasting snow can arrive as early as late October or as late as early December, and the village usually has no snow from mid-April to mid-November.
  (1 site, this month or last, https://rovaniemisanta.com/de/beste-reisezeit)
- [neutral] Snow often starts in late November but is not guaranteed; accommodation can be 20–40% cheaper than at peak times. Choose late November only if you can be flexible about snow cover.
  (1 site, 5 months ago, https://hungrytravelfamily.com/blog/finland/how-expensive-is-a-trip-to-rovaniemi-real-costs-from-locals)

**10. Where can I eat well without spending a fortune?**
221 ms from this machine, 3.7 ms lookup on the server, 8 tips.
- [neutral] The guide estimates daily food costs at 30–45€ on a budget, 60–90€ mid-range and 100–150€ for luxury dining. Cooking in a cabin can reduce spending compared with eating out.
  (1 site, 8 months ago, https://laplandtripplanner.com/lapland-costs-budget-guide)
- [warning] Village restaurants are described as pricey; consider eating in central Rovaniemi instead. A quieter café at the back of the village was praised for its hot chocolate.
  (1 site, 8 months ago, https://laponie-recits.com/village-pere-noel-rovaniemi)

**11. Is a glass igloo worth the price?**
172 ms from this machine, 11.4 ms lookup on the server, 8 tips.
- [warning, Glass Resort] A traveller felt the glass igloo stay was probably not worth the money, despite enjoying it.
  (1 site, about 2 years ago, https://reddit.com/r/Europetravel/comments/1k2mwgd/finland_glass_igloos_accomodation_recommendation)
- [neutral, Arctic SnowHotel & Glass Igloos] September is the lower-price glass-igloo season: the page lists the standard igloo at about 200€ and the family igloo at 391€. The snow hotel is not open then.
  (1 site, 3 months ago, https://laplandtripplanner.com/arctic-snowhotel-glass-igloos-rovaniemi)

**12. Do I need a driving licence for the snowmobile safari and what about damage costs?**
228 ms from this machine, 21.3 ms lookup on the server, 8 tips.
- [neutral] A 2-hour snowmobile safari costs €100–€160 per snowmobile, often shared by two people. Drivers need a driving licence.
  (3 sites, 6 months ago, https://hungrytravelfamily.com/blog/nordic/lapland-trip-cost-2026 , https://laponie-recits.com/rovaniemi , https://rovaniemi.tours/it/best-winter-tours-and-activities)
- [neutral] Snowmobile safaris cost about €120–€180 per person, and you need a driving licence to drive one yourself.
  (2 sites, 2 months ago, https://adrianoboezio.it/destinazioni/quanto-costa-viaggio-lapponia , https://cuantocuestahoy.es/cuanto-cuesta/viaje-laponia)

**13. Which reindeer farm do travellers recommend?**
184 ms from this machine, 6.9 ms lookup on the server, 8 tips.
- [praise, Jaakkolan Porotila] A traveller had a private reindeer visit at Jaakkolan Porotila and found the farm’s history added to the experience.
  (1 site, about 2 years ago, https://kimkim.com/trip-reviews/ORyP2N8w)
- [neutral, Wonderlapland] The sleigh ride on the reindeer farm visit was described as short, though one traveller felt it still allowed enough time with the reindeer.
  (1 site, The page shows no date, so this may be old., https://getyourguide.com/en-gb/wonderlapland-s242185)

**14. What disappointed people most in Rovaniemi?**
178 ms from this machine, 20.4 ms lookup on the server, 8 tips.
- [warning, Santa Claus Village] The writer found Santa Claus Village disappointing, with many souvenir shops selling low-quality items at very high prices; a quick visit may be enough.
  (1 site, 7 months ago, https://asfarasyoucan.com/tre-giorni-lapponia-finlandese-itinerario)
- [warning, SnowGlow Winterpark] Reviews cited on the page describe the ice rink as small and the skates as outdated, so it may disappoint visitors seeking a serious skating session.
  (1 site, 9 months ago, https://somewheregood.com/rovaniemi-snowglow-winterpark-entry-ticket)

**15. Is the night train from Helsinki a good idea?**
223 ms from this machine, 5.6 ms lookup on the server, 8 tips.
- [neutral] The overnight train from Helsinki to Rovaniemi takes about 12–13 hours, usually leaving in the evening and arriving in the morning at Rovaniemi city centre.
  (3 sites, 7 months ago, https://hungrytravelfamily.com/blog/lapland/how-to-get-from-helsinki-to-rovaniemi-train-plane-or-drive , https://adondeviajar.es/rovaniemi-casa-papa-noel-finlandia , https://chrisfarris.com/post/finland2022)
- [neutral] The Santa Claus Express takes about 12 hours overnight from Helsinki to Rovaniemi. Typical one-way fares are €30–90 for a seat or €100–300 per cabin for 1–2 people.
  (5 sites, 6 months ago, https://guidancedmc.com/journal/how-to-get-to-lapland-finland , https://asfarasyoucan.com/tre-giorni-lapponia-finlandese-itinerario , https://laplandtripplanner.com/rovaniemi-guide)

**16. How much money do I need per day in Rovaniemi?**
162 ms from this machine, 15.3 ms lookup on the server, 8 tips.
- [neutral] A well-rated hotel breakfast can help you save money by keeping you full through the morning.
  (1 site, 5 months ago, https://reddit.com/r/FinlandTourism/comments/1uuhk6d/things_i_should_knowdo_when_i_come)
- [neutral] Self-catering in a cabin can save 30-40€ per day on food, according to the guide.
  (1 site, 8 months ago, https://laplandtripplanner.com/rovaniemi-guide)

**17. Are the husky farms ethical, how are the dogs treated?**
157 ms from this machine, 5.4 ms lookup on the server, 8 tips.
- [neutral] Before booking a husky farm, ask where the dogs live, how many runs they do daily, how much rest they get, what happens in summer and how retired dogs are cared for.
  (1 site, this month or last, https://huskyridelapland.com/guides/rovaniemi-husky-safari)
- [neutral] Before booking, ask how many runs each dog does daily and what happens to dogs after retirement; the page advises choosing kennels that answer openly.
  (1 site, this month or last, https://rovaniemihuskytour.com/fr)

**18. What do travellers say? [business: Bearhill Husky]**
203 ms from this machine, 45.6 ms lookup on the server, 8 tips.
- [neutral, Bearhill Husky] A solo traveller on Bearhill Husky's Santa's Husky Rides should expect to share a sled with people outside their party.
  (1 site, 2 months ago, https://joinaino.com/blog/husky-vs-reindeer-safari)
- [neutral, Bearhill Huskies] A traveller said Bearhill Huskies picked them up from Santa Claus Village after they booked directly with the company.
  (1 site, 11 months ago, https://reddit.com/r/Rovaniemi/comments/1q9g2b9/husky_sledding_recommendations)

**19. Lohnt sich die Polarlichter Tour in Rovaniemi?**
256 ms from this machine, 62.2 ms lookup on the server, 8 tips.
- [neutral] Northern lights are not guaranteed on a tour. If the sky is clear, you can also look for them from a dark spot near Rovaniemi, including about 500 meters from the city center.
  (1 site, 2 months ago, https://reddit.com/r/FinlandTourism/comments/1ws3t5f/staying_in_rovaniemi_for_4_days_rented_a_car_any)
- [neutral] Aurora tours usually leave after 18:00 and travel away from city lights; the aurora is generally visible only outside central Rovaniemi.
  (1 site, 6 months ago, https://profumodifollia.it/escursioni-rovaniemi-lapponia-quali-fare)

**20. Where is the best surfing beach in Rovaniemi?**
173 ms from this machine, 25.2 ms lookup on the server, 8 tips. Marked thin.
- [neutral] For independent aurora watching near central Rovaniemi, the page suggests Arktikum beach or Ounasvaara hill; without a tour, you have no transport if clouds arrive.
  (1 site, 6 months ago, https://lapland-adventure-guide.com/de/nordlichter)
- [neutral] If you watch independently, the page suggests Arktikum beach or Ounasvaara hill. You will have no transport to follow clear skies elsewhere and no thermal suit.
  (1 site, 6 months ago, https://lapland-adventure-guide.com/northern-lights)

lookups: 20, median 200.39 ms, slowest 908.82 ms

### For atlas1 and for the search pages: how to use this in code
No network, no model, synchronous, 4 to 60 ms:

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
"travellers say" before it. Import it only in server code: the data file is 10.8 MB.

### Not done
- The cloud browser was not used. Keenable read 2,974 of 2,993 pages, so no page needed it.
- No Vercel cron rebuilds the data. A rebuild is three commands on a machine with the two keys, about 40
  minutes and $2.50 for everything, a few minutes for new pages only (pages already read are kept).
- Disappointments is the thinnest topic by its own label (50 tips). The warnings are there, 1,803 of them (and 1,245 tips of praise),
  under the topic they are about (husky, food, booking), and a question with words like "disappointed" or
  "avoid" lifts them.
- Local Finnish news is thin: 61 news pages, most in English.

### What the lead must decide
1. **Reddit and TripAdvisor.** Keenable returns their pages from its own index and we read them only there,
   never directly. reddit.com's robots file turns general crawlers away, and TripAdvisor's terms forbid
   scraping. We store no text from them, only our own short wording, a link and a date (1,087 links to Reddit, 716 to TripAdvisor). If you want them
   out, say so: it is one line in `collect.mts` and a rebuild of a few minutes.
2. **Guides written for search engines.** Many "guide" sites about Rovaniemi look machine written and repeat
   each other. They are marked `kind: guide` (815 of 2,393 pages) and first hand pages rank above them. Tell
   me if guides should count less, or be dropped.
3. **Serious claims.** 96 serious claims about named businesses were found and none is shown. That is the
   safe side. If you want them shown when two sites agree more loosely, I advise against it today.
4. **The card on the live site** sits behind the stage key. Say if strangers should see tips on a public
   page too. The search pages in docs/SEO-PAGES.md can call `lookupTips` directly.
