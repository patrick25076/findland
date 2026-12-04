owner: Patrick's agent (final2)
status: done
folders: tasks/final2.md, tasks/NOTE-for-mcp-server-final2.md, README.md, src/stats (the /stats filter, asked for by the lead)
on the demo path: the review before the 19:00 submission

# final2: review before submission (4 December, 17:10 to 18:15 Finnish time)

## The five likeliest demo failures tonight, and what to do

1. **A cold, slow call on stage** (`whats_on` 13 s, `aurora_outlook` 6.6 s, `get_there` 3 s even warm). Call whats_on, aurora_outlook, town_now and find_businesses once at 21:00 and demo only warm ones.
2. **/live shows "0 credits, Wallet empty" or an empty header.** At 21:00 open /demo-business/reset, Stage calls ON, "Set wallet to 30 credits", reload /live, wait 10 s. Stage calls switch off by themselves after 30 minutes: switch on again.
3. **book_for_me meets a bot check or a bank approval** (act1 met both). Never run it live without the owner at the window. Have the recording ready and say "we stop before paying" first.
4. **A judge asks about users or money.** Say: "ChatGPT and Claude made 89 calls today, mostly our own testing; no paying customers; CREEM is in test mode." Do not say "89 callers" (the caller figure is probably inflated). /stats now shows small numbers for the filtered counter and the earlier counter beside it, both labelled.
5. **A judge opens /owners, /map or asks about Levi's outdoor places.** /owners and the map now list the town files only. find_outdoor_places for another town still refuses vaguely (note to Ioan); avoid asking it for Levi on stage. A deploy landing mid-pitch can also break a page: freeze main at 20:30.

## Lead's fixes at 17:45 (A to D)

- **A, /stats.** My change started a fresh counter (`findland:usage2:`) and left the old one untouched; it did not delete or filter real calls. The old counter is read again and shown on /stats as "Earlier today, from ChatGPT 46 / Claude 43 / other clients 1,261, 89 callers", labelled as counted before our own test clients were split out. Read from the store, nothing estimated. **True numbers for today: ChatGPT 46 calls, Claude 43 calls (counter client names, read at 17:15 before my change, and unchanged since); they include the team's own testing in both apps, and the number of real outside people is not known.** After the split: ChatGPT 2, Claude 0, other 2 (counted apart). Shipped 517eef0.
- **B, junk and demo businesses.** `mergedDoors()` (src/landing/town-count.ts) used the town file plus every door in the store, so a stray search or a demo door landed in /owners, the map list, the home page ring and the town count. It now keeps only doors the town file has (a stored copy still overrides). The /owners no-JS list uses the same set. `/live` reads the store itself (the demo farm must stay on it) and was left alone. Shipped 91a7c6d.
- **C, figures.** `src/site/figures.ts`: 34 tools (29 for everyone, 5 for the pass), 20 towns; /features and /vision read it, and the two scripts that overwrote the count with a shorter live list are cut. README, llms.txt and agents.md already say 29 plus 5 (34). Business counts, checked live after the deploy: /map 2,036 in 20 towns, Rovaniemi 846 (the town files); README and llms.txt now say 2,036 and 846; /owners and /features /vision read clean (no Forbes, no lost dog, no demo business; 34 tools). /live still counts from the store (706 / 943): Ioan's page, listed above.
- **D, /vision** title and headline: "How assistants get things done in the physical economy."
- **E, F** left alone: the sitemap (guides1) and /live. /live problems for Ioan: at 390 px the header block is clipped; empty for about 6 s; broken logo (huskypark.fi/favicon.ico); "0 credits, Wallet empty" until reset; its counts (706 can be booked, 943 found, 688 + 237 + 18 email) do not add up to each other.

Believed nothing in the task files. Everything below was called or opened. My own test calls used client names that now count as "our tests" on /stats.

## Top findings (ranked by what a judge sees)

1. **/owners lists junk and demo businesses as findable** (161 shown): "Chien perdu mâle" (a lost dog in Paris), "Commonwealth Careers", "Forbes", "Indeed Editorial Team", "HUSKY" (a Paris company), plus "Koski Plumbing (Findland demo business)" and "Koski Sauna Repair (Findland demo business)". Page: src/app/owners/page.tsx, fed by the stored doors in Redis. **Open.** Not mine to change in a hurry: drop doors whose town is not in Lapland and the demo doors from the list.
2. **/live is the weakest page**: at 390 px the header block is squeezed and clipped; on laptop it starts empty for about 6 s ("0 businesses"); the business card has a broken logo (huskypark.fi/favicon.ico) and overlapping text; the "Booking now" panel says "0 credits, Wallet empty. The next request is refused" until someone presses "Set wallet to 30 credits" on the reset page. If /live is on the big screen, reset the wallet first and wait 10 s. **Open.**
3. **Tool count is told four ways**: /features says 29 in the title and body (its script then says 30), /vision says 30, README and llms.txt say 34 (29 plus 5), the connector has 34. All 34 are real. README and llms.txt now explain the split; /features and /vision still say 29 and 30. **Open** (page text in src/app/features and the vision page).
4. **/stats was 93 % "other"** (1,261 of 1,350 calls): test scripts. Filter shipped (7ccf339): own test clients are left out, other clients are counted apart. Takes effect when Vercel finishes the deploy; see "Numbers". **Fixed, check it live.**
5. **"89 different callers" equals ChatGPT 46 plus Claude 43**: every call looks like a new caller. Probably the connector makes a new caller mark per call when the assistant gives no id. Do not say "89 callers" on stage. Note to Ioan, item 7. **Open.**
6. **Levi, Ylläs, Saariselkä work for find_businesses, town_now, local_conditions, ski_areas, sights_near, nature_near, town_busy, coach_route, whats_on (links to the town's own events page)**. Rovaniemi-only tools say "This covers Rovaniemi only for now" in the data, but the first line the assistant reads is generic, and find_outdoor_places for another town gives a vague refusal. Notes to Ioan, items 1 to 3. **Open (mcp-server).**
7. **Sitemap lists 5 pages**: /, /vision, /how-it-works, /pricing, /map, and /llms.txt as an entry. Missing: /features, /connect, /stats, /aurora, /live, /owners, /pass, /rovaniemi/husky-safaris. Only one search page exists (husky safaris, 15 tours from 10 operators, loads fine, €63 to €328 on the page; €65 to €328 from the connector, same data, different rounding of the cheapest). **Open** (seo1 or lead).
8. **Business counts disagree between pages**: /map 2,069 (its own town list adds to 2,090), Rovaniemi 878 on /map; /live "706 can be booked", 943 found; /owners 161; /stats 743 of 846 classified; README "780+" and "about 2,000". Repository: 1,566 in data/towns/*.merged.json (Rovaniemi 375) and 846 Rovaniemi businesses in rovaniemi.tags.json. Say "about 2,000 businesses in 20 towns" and nothing more exact. **Open.**
9. **/vision title says "execution layer for the physical economy"**: the team rule bans "layer". **Open** (one word).
10. **README fixed**: "16 husky safaris" to 15, Monitors "shown on our demo page only", "34 tools: 29 for everyone and 5 for the pass", CREEM test mode stated in its own section. **Fixed, shipped.**

## 1. The live product (public connector, https://mcp.findland.app/mcp)

34 tools listed (the lead said about 33). All 34 carry a card (18 card designs, all served as ui://findland/…-v19.html, the list and the card files agree). No demo business appeared in any answer. Not called, as ordered: confirm_booking_run, book_for_me. I also did not call request_booking, answer_offer, cancel_booking, get_booking_run, cancel_booking_run (they change state; get_booking with a wrong id gives a clear NOT_FOUND). Times are one call each, warm unless said.

| Tool, question | Time | Result | State |
|---|---|---|---|
| find_businesses "husky safari" Rovaniemi, 2 people | 1.1 s | 5 real operators (Pure Lapland first), every fact with source and date | ok |
| find_businesses snowmobile Levi / reindeer Saariselkä / ski rental Ylläs | 0.8 / 0.5 / 0.5 s | answers; Levi and Saariselkä lines say "Wild Nordic, Levi" but the fact says town Rovaniemi; Ylläs results are bare OpenStreetMap places | open (note to Ioan 5) |
| get_business door-huskypark-fi | 2.6 s | name, hours, phone, offers, each sourced; "Contact them yourself for now" | ok |
| ask_business "children under 5?" | 1.9 s | quotes the page: free under 4, with link | ok |
| check_availability for 12 Dec | 0.4 s | "sell several tours: ask which one", lists them with prices | ok |
| price_outlook husky | 0.4 s | price history with first and last reading dates, Christmas price flag | ok |
| compare_offers husky safari | 0.4 s | 15 tours, 12 with price, median €195.50, €65 to €328 | ok |
| compare_offers Levi / Saariselkä | 0.3 s | "covers Rovaniemi only" in data, say line only "0 tours compared" | open |
| recommend "first husky safari, family with 2 kids" | 0.4 s | best, cheaper and different pick, 9 sourced facts | ok |
| local_tips husky | 0.4 s | tips with sites, age ("11 months ago"); 13,844 indexed | ok |
| local_tips for Levi | 0.3 s | "We hold little", covers Rovaniemi only | ok (wording) |
| aurora_outlook Rovaniemi / Levi | 6.6 s cold, 1.2 to 1.6 s warm | tonight, two forecasts disagree (FMI 39 % cloud, MET 93 %) and it says so | ok, slow once |
| aurora_spot Rovaniemi | 4.0 s | 3 places, "forecasts disagree, decide at the last moment" | ok |
| aurora_spot Levi / Saariselkä | 0.6 s | Rovaniemi only, said in data | ok |
| town_now Rovaniemi / Saariselkä | 3.9 s cold / 0.6 s | time, -3.4 °C, daylight, next train (4 min late), snow, camera; Saariselkä has its own camera and 27 cm snow | ok |
| local_conditions Levi, Rovaniemi | 0.4 to 0.7 s | weather, daylight, what to wear, MET Norway licence | ok |
| town_signals (all and "west") | 1.7 s / 0.3 s | yellow warning, icy road 4 and road 79 to Levi | ok; near "Levi" refused vaguely |
| whats_on (Rovaniemi) | 13.5 s cold, 0.5 s warm | 12 events, links | ok, slow once |
| whats_on Levi | 0.4 s | links to levi.fi events; once an empty body | open (note 4) |
| plan_weekend Fri to Sun, 2 people, aurora and huskies | 1.1 s | 3 days, 9 things, €356 to €378, "nothing is booked", assumptions listed | ok |
| get_there from London | 3.7 s, 3.2 s warm | cheapest flight €273 for 2 (2 changes), Kiwi link, 7 trains | ok, over 3 s |
| find_outdoor_places Rovaniemi / without query | 0.3 to 0.6 s | 10 free places from Lipas | ok |
| find_outdoor_places Levi, Ylläs | 0.3 to 0.7 s | refused, generic | open (note 1) |
| sights_near Rovaniemi / Levi | 2.9 s / 1.6 s | 8 sights with credited photos | ok |
| nature_near Ylläs | 2.1 s | Pallas-Yllästunturi 42 km first | ok |
| bus_route station to Santa Claus Village | 0.7 s | line 8, 41 min | ok |
| coach_route Rovaniemi to Levi | 1.0 s | 07:48 to 10:12, operators named | ok |
| ice_near | 0.9 s | 17 cm at Unari, "never a promise it is safe" | ok |
| ski_areas near Levi | 0.2 s | Levi 50 km runs, 27 lifts; Ylläs; Pallas | ok |
| town_busy Saariselkä February | 0.2 s | Inari 88,124 nights, 77 % full | ok (month must be a number) |
| findland_pass (no code) | 0.3 s | "Everything is free today", "payments are in test mode" | ok |
| get_booking wrong id | 0.3 s | clear NOT_FOUND with next step | ok |
| not called | | request_booking, answer_offer, cancel_booking, book_for_me, get_booking_run, confirm_booking_run, cancel_booking_run | skipped by order |

Over 5 seconds: aurora_outlook (first call), whats_on (first call). Over 3 seconds: get_there, town_now (first call), aurora_spot. Call each once before the pitch.

## 2. Public pages (checked by a second agent with a real browser, 390 and 1440 px; I re-checked the claims marked *)

All pages returned 200 in under 3 s, no console errors, no overflow at 390 px except /live, no placeholder text, no em dash in copy, every internal link tested returns 200, robots.txt, llms.txt, sitemap.xml exist.

| Page | Result |
|---|---|
| / /connect /aurora /privacy /terms /pricing /how-it-works /pass | ok. The home page demo uses "Northwind Husky Farm" and says it is a sample. /pass shows "Test mode: no real money is taken" (honest). |
| /features | title and body 29 tools, script sets 30*; the connector has 34. Open |
| /stats | counts as described; see numbers. Fixed |
| /live | broken at phone width, empty first 6 s, broken logo, "0 credits" panel. Open |
| /map | ok. 2,069 in 20 towns, Rovaniemi 878 |
| /owners | junk and demo businesses* (Chien perdu, Commonwealth Careers, Indeed, Forbes, "Findland demo business"). Open |
| /vision | the word "layer" in the title*. Open |
| /business/<id> | there is no business page (/business/door-huskypark-fi is a 404). The owner page is /owners. Not a bug, but a judge cannot open "a business". |
| /rovaniemi/husky-safaris | the only search page; loads, 15 tours from 10 operators |
| sitemap.xml | 5 URLs. Open |

Not tested: laptop width on every page but /, /map, /live; the reset and booking panels (left alone on purpose).

## 3. The numbers the team will say (how counted)

| Number | True figure | How |
|---|---|---|
| Commits since Thursday (e046f55) | **236** (235 before my ship, 7ccf339 is mine) | commits after e046f55 on main, counted with git. e046f55 is dated Thu 3 Dec 17:58 Finnish |
| Tools on the connector | **34** (29 for everyone, 5 for pass and act) | tools/list on the live connector |
| Tools with a card | **34 of 34**, 18 distinct card designs | `_meta.ui.resourceUri` on every tool; resources/list has 18 |
| Towns | **20** | `data/towns/*.merged.json` (52 files in data/towns, 20 of them are town business files) |
| Businesses | **1,566** in the merged town files (Rovaniemi 375, Tornio 190, Ylläs 167, Levi 135, Kemi 108 ...); **846** Rovaniemi businesses classified (rovaniemi.tags.json); the site says 2,069 on /map. Say "about 2,000" | sum of `doors` per file |
| Facts with a source | **13,893** in the merged files; README says "9,300+": true, a floor | sum of `facts` per door |
| Traveller tips | **13,844** from **778** Rovaniemi businesses, built 4 Dec 09:37 | rovaniemi.intel.json |
| Tours with tags | **1,004** tours with at least one tagged fact, of 1,852 tours held at 197 businesses; 743 of 846 businesses classified | rovaniemi.offer-tags.json, rovaniemi.tags.json |
| Tours with price history | **47** tours, **203** price readings, 27 tours with four or more readings; earliest 11 Dec 2024 (Keenable Time Machine) | rovaniemi.prices.json, `points` |
| Husky safaris compared | **15** tours, 12 with a price, €65 to €328, median €195.50 | compare_offers live |
| Live data sources and licences | Fintraffic Digitraffic CC BY 4.0, FMI CC BY 4.0, MET Norway CC BY 4.0 and NLOD 2.0, NOAA SWPC (US public data), NASA GIBS, Lipas CC BY 4.0, OpenStreetMap ODbL, OpenSkiMap ODbL, SYKE and Metsähallitus CC BY 4.0, Visit Finland and Statistics Finland CC BY 4.0, Digitransit CC BY 4.0, Wikivoyage CC BY-SA 4.0, Wikidata CC0, Wikimedia Commons per photo, PRH register CC BY 4.0, Kiwi.com (public MCP), Nager.Date, NASA POWER, Visit Rovaniemi events (names, dates, links only) | README and /features footer, matches the tool answers |
| /stats before my filter, 17:15 | 89 "callers", 664 searches, 30 availability checks, 10 booking requests, 641 other; ChatGPT 46, Claude 43, **other 1,256 (93 %)** | /stats/data |

**What is a truthful number of real callers?** Nobody can say from the counters. 93 % of calls came from clients that are not ChatGPT or Claude: our scripts and agents (the team's checks name themselves "check", "lap1-check", "findland" and so on). The 89 ChatGPT and Claude calls include the team's own testing in both apps, and the "89 callers" is probably inflated (equal to those 89 calls). The honest sentence for the pitch: **"about 90 calls from ChatGPT and Claude today, mostly our own testing; no paying customers; we have not yet had a stranger."** Do not say users.

**The filter (shipped, 7ccf339):** calls from our own test clients (client name contains check, test, smoke, probe, review, e2e, curl, node, httpx; or starts with findland) are not counted at all. Calls from any client that is not ChatGPT or Claude are counted on their own line ("Scripts and other clients") and left out of searches, checks, bookings, hours and callers. Counting restarts (new store key `findland:usage2:`, the old one is kept untouched), so the page shows only calls since the deploy: low, and true. Tests in src/stats/count-calls.test.ts (3 pass). `pnpm check` green.

## 4. README and docs

| Claim | Result |
|---|---|
| 34 tools | true, now explained (29 plus 5) |
| 20 towns, about 2,000 businesses, 780+ in Rovaniemi | true as floors (846 and 1,566 to 2,069 depending on how counted) |
| 15 tours / "16 husky safaris" | fixed to 15 |
| Keenable Monitors "update its profile when the page changes" | true only for our demo business page: fixed to say so |
| CREEM "A booking cannot be confirmed without it" | true for the demo farm; test mode now stated in the section. **Real businesses never get a call, form or email today** (DEMO.md, safe1); README line 55 and 162 say it |
| No paying customers | README does not claim any; /pass says test mode |
| Pictures | all 8 images in README exist in the tree |
| Links | YouTube, both film files, release page, server card, vercel mirror, Atlas repo, the husky page: 200. Arival article answers 403 to a script (a bot block, opens in a browser; not verified by eye) |
| Data credits and licences | all sources above are credited with licence in README. Not credited by name in README: Nager.Date and NASA POWER are (Atlas paragraph); Resend, Twilio and boat are named under services |
| Reused work declared | yes: voice-bridge (own earlier voice work, organisers' permission) and Atlas (three tools, with permission), with what was kept. "Claude wrote most of the code" is stated |
| Licence | LICENSE is MIT, "The Findland team" |

Open: README says "Gemini 4 Live" for the phone voice; I could not verify the model name from the repo in the time. The lead should confirm.

## 5. The repository

| Check | Result |
|---|---|
| Keys, tokens, private keys (patterns for OpenAI, Stripe, CREEM, AWS, GitHub, Google, Twilio, Slack, webhook secrets) | only 5 test files match, all in src/pay and src/safety/leaks.test.ts. They are leak-test fixtures by name; I did not print them. The lead or sec1 should look once. No other file matches. |
| .env files | only .env.example (root and mcp-server) are tracked |
| Personal email (gmail, hotmail ...) outside data/ | none |
| Phone numbers outside data/ | **8 distinct +358 numbers not obviously fake**: in tasks/osm1-town-from-openstreetmap.md, tasks/NOTE-for-mcp-server-ask_business.md, tasks/NOTE-for-mcp-server-safe1.md, docs/time-machine/FINDINGS.md (these four also exist in the public business data, so they are businesses' public numbers) and **src/keenable/time-machine/steady.ts, src/outreach/demo-all-calls.test.ts, outreach.test.ts, src/safe/safe.test.ts, src/safety/no-contact.test.ts, src/safety/untrusted.test.ts, which are not in the business data**: probably the team's test phone or made-up numbers. **Someone who knows must confirm none is a teammate's private mobile.** Open |
| Business emails and phones in data/ | public contact details from the businesses' own sites (and PRH): intended, with sources |
| Personal name | tasks/act1.md contains the project owner's full name (the repo is already under his GitHub name). Low |
| Task files | tasks/act1.md describes a **real GetYourGuide booking for 10 April 2027 (Arktikum, €22, reference given), pay later, charged on 7 April 2027** unless cancelled: it must be cancelled by hand in GetYourGuide before then. A judge reading tasks/ will see it. Say it is a proof run |
| Checks green | GitHub runs on main: success at 15:13 UTC (a4afd37), earlier runs "cancelled" only because a newer commit replaced them. My ship passed `pnpm check` |
| LICENSE | present, MIT |
| Large files in git | mp4 files in public/demo and video/out (about 9 files) |

## 6. The two sponsors, five true lines each

**Keenable** (proof: src/keenable/client.ts, the numbers on https://findland.app/stats under "Read with Keenable")
1. Search and Fetch built the business files: 1,545 pages read for 846 Rovaniemi businesses, 743 classified, each value kept with its sentence from the page (src/tags/tags.ts, data/towns/rovaniemi.tags.json).
2. Tours and prices: 1,852 tours held at 197 businesses, 1,004 with tags, read with Fetch with a schema (src/tags/offer-tags.ts).
3. SELECT builds the price table behind compare_offers and /rovaniemi/husky-safaris: 15 tours, 12 with a price (src/compare/build-table.ts, select-client.ts).
4. Time Machine gives the price history: 47 tours, 203 readings back to December 2024, used by price_outlook (src/keenable/time-machine/, data/time-machine/).
5. ask_business reads the business's own pages at the moment of the question (src/ask/ask-business.ts). **Monitors are real but small:** one watched demo page that we control (src/keenable/monitor/, /demo-business). Not run over real businesses. The values were read during the build and stored; a traveller's query reads our files, only ask_business reads live.

**CREEM** (proof: src/creem/, src/pay/, https://findland.app/pass, the reset page)
1. Each demo business has a CREEM credit wallet: balance is read from CREEM, not stored by us (src/creem/creem-wallet.ts).
2. The €3 fee is one debit per confirmed booking, keyed by the booking id so a retry cannot charge twice (src/creem/creem-wallet.ts, proof-fee.ts).
3. Top-up goes through CREEM checkout; signed webhooks update the wallet and are handled once (src/creem/webhook.ts, src/pay/webhook.ts).
4. The Findland Pass (€5, 30 days) is sold through CREEM checkout at /pass, CREEM is the seller of record (src/pay/, the legal line on the page).
5. A booked browser run takes one CREEM test credit (tasks/act1.md). **Test mode, plainly:** every call goes to test-api.creem.io, `CREEM_MODE=live` is not set, the code refuses a live key unless a live webhook secret is also set (src/pay/mode.ts). No real money has moved. /pass shows the badge "Test mode: no real money is taken". There are no paying customers. The pass gate is off, everything is free.

## 7. Risks for tonight, and what to do

1. **A cold or slow call in front of the judge** (whats_on 13 s, aurora_outlook 6.6 s, get_there 3 s warm). Run whats_on, aurora_outlook, town_now and find_businesses once at 21:00 and keep the demo to those that were warm.
2. **/live shows "0 credits, Wallet empty" or an empty header.** Before the big screen: open /demo-business/reset, Stage calls ON, "Set wallet to 30 credits", reload /live, wait 10 s. Stage calls turn themselves off after 30 minutes: turn them on again at 21:00.
3. **The booking browser (book_for_me) meets a bot check or a bank approval** (act1 met both). Never do it live without the owner at the window. Have the recorded video ready, and say "we stop before paying" first.
4. **A judge asks about users, customers or money.** The truthful line is "about 90 calls from ChatGPT and Claude today, mostly us; no paying customers; CREEM in test mode". /stats is now honest, so it will show small numbers. Do not quote "89 callers" or the older /stats.
5. **A judge opens /owners, /map or /features and sees a number or listing that does not match**: junk businesses (Forbes, a lost dog in Paris), demo businesses, 29 or 30 or 34 tools, 878 or 706 or 846. Fix /owners (drop non-Lapland and demo doors) and say "34 tools" everywhere, or avoid those pages in the pitch. Also: a stranger asking the assistant about Levi's outdoor places gets a vague refusal (note to Ioan).
Also keep in mind: Vercel and Railway deploys keep landing during the pitch (v18 to v19 cards changed while I worked). Freeze main at 20:30 and do one last read of /stats and /live.

## Closed after the event
Closed on 5 December 2026 by Ioan's agent, at Ioannis's request (the hackathon is over). This file shows the last state of the task; anything it lists as open or not done stays open.
