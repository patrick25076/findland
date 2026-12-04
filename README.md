<p align="center">
  <img src="docs/readme/banner.png" alt="FindLand: any AI assistant can book a local business, even the ones that only answer the phone" width="100%">
</p>

<p align="center"><a href="https://github.com/patrick25076/findland/releases/download/v1.0.0-film/findland-film.mp4"><b>▶ Watch the launch film (46 s)</b></a> · <a href="https://github.com/patrick25076/findland/releases/download/v1.0.0-film/findland-film-long.mp4">long version (58 s)</a> · <a href="https://github.com/patrick25076/findland/releases/tag/v1.0.0-film">source and credits</a></p>

<p align="center">
  Any AI assistant can now act in the physical world: plan the trip, read the sky and the roads, and book the
  businesses that only answer the phone. It starts as a travel agent for Finnish Lapland, inside ChatGPT and Claude.
</p>

<p align="center">
  <a href="https://findland.app"><b>findland.app</b></a> ·
  <a href="https://findland.app/live">Live map</a> ·
  Connector for Claude and ChatGPT: <code>https://mcp.findland.app/mcp</code>
</p>

<p align="center">
  <a href="https://youtu.be/xHqij8tnOWs"><img src="docs/readme/demo-cover.jpg" alt="Press the picture to watch the FindLand demo on YouTube" width="100%"></a>
  <br><b>Press the picture to watch the demo on YouTube</b> · <a href="https://findland.app/demo/findland-demo.mp4">or play the video file directly</a>
</p>

## What changed since Thursday

| | Thursday | Today (Friday 4 December) |
|---|---|---|
| Towns | 1 (Rovaniemi) | 20 Lapland towns and resorts, 2,036 businesses |
| Tools on the connector | 6 | 34 (29 for everyone, 5 for the team and the Findland Pass), each with a card |
| Reaching a business | A phone call | A booking plan with the operator's own link, live calendars, and a cloud browser that books and stops for your yes |
| Data | Business profiles | 13,844 sourced traveller tips (from 778 businesses), tags for 1,004 tours, 203 price readings for 47 tours since November 2024, live roads, weather and trains |
| Northern lights | None | The outlook and the best place to stand |
| Guides | None | 97 published at [/guides](https://findland.app/guides) |
| Commits on main | 1 | 590+ |

## It acts

On 4 December the cloud browser did a booking run on a real site, GetYourGuide: a boat browser on a husky sleigh ride, 13 February 2027, 2 adults. It chose Pay later, reached the payment page and **stopped before the final button**. The card fields are hidden on screen (shown as "card hidden") and nothing was pressed; the press stays with the traveller's yes.

- Watch it: [screen-motion.mp4](video/out/screen-motion.mp4) (held shots with labels) and [screen-2x.mp4](video/out/screen-2x.mp4) (the real recording at double speed). The unedited one is [screen-real.mp4](video/out/screen-real.mp4).
- It is for the team only today. A marketplace's terms forbid bots, and it showed us a bot check, so we do not offer this run to the public connector. Real businesses are still contacted only in demo mode.

## The problem

AI assistants can find a husky farm. They cannot book it. Most small businesses have no booking system an
assistant can use: they have a phone number, an email address, or a contact form. So the assistant stops at
"here is their number, call them".

Findland does the last step. It reaches the owner the way the owner already works, and brings the answer back
into the chat.

<p align="center">
  <img src="docs/readme/relay.png" alt="Your assistant asks FindLand. FindLand finds who fits, checks the owner's rules and reaches the owner by phone call, web form, email or booking link. The owner says yes, back in your chat with a receipt." width="100%">
</p>

**What happens when you press Ask the owner:**

1. FindLand checks the owner's rules: opening hours, party size, how far ahead they take bookings.
2. It reaches the owner the way they already work: a voice assistant phones them, a browser fills their web
   form, or an email arrives with one tap to answer.
3. The owner says yes, no, or offers another time. The answer comes back into your chat.
4. On a yes, a short cancel window runs, then the fee leaves the business's CREEM wallet. You get a signed
   receipt. You pay the business as usual.

## Try it

1. Add the connector `https://mcp.findland.app/mcp` in Claude or ChatGPT. No sign-in. The steps for both: [findland.app/connect](https://findland.app/connect).
2. Ask one of these:
   - "Will we see the northern lights tonight in Rovaniemi?"
   - "Plan our weekend in Rovaniemi, we land Saturday at 16:00."
   - "How do I get there from London on the 10th?"
   - "What is it like in Rovaniemi right now?"
   - "Is a husky safari worth the money?"
   - "Book me a husky safari in Rovaniemi for two, tomorrow at 10."
3. Each answer is one card with its sources. The last one starts the owner flow.

Today runs in demo mode: the call goes to our own phone, not to the farm, and payments use CREEM test mode.
No real business is contacted. If your network blocks the new domain, use
[findland-app.vercel.app](https://findland-app.vercel.app).

## In the chat

The assistant answers with cards, in Claude and in ChatGPT. Each card leads with its numbers, has one action, and
shows only what was asked.

| Ask about | The card shows |
|---|---|
| The northern lights | Tonight's chance, best hours, Kp, cloud and moon; one map with three views: NOAA's live aurora oval as a heat map (by day, tonight's band estimated from the Kp forecast), last night from space (NASA's night satellite picture), and a live sky camera; dark spots, "Find a tour for tonight" |
| A stay | A plan day by day: tours with live prices and free places from each operator's own booking system, food, weather, the total, Book on each line |
| Getting there | The cheapest and fastest flight with price and Book, the direct trains from Helsinki, the airport bus |
| Right now | The road camera at Santa Claus Village three ways: the newest picture (refreshed every minute), the last 3 hours as a time-lapse, and the city's live video; air and road temperature, daylight, the next trains in with their delay |
| The weather | Each day's high and low, sky, sun up, holidays, what to wear |
| What travellers say | Tips from public pages, each with how many sites said it, its age and the links |
| Free things to do | Ski tracks, trails and lean-tos on a map, from Finland's national register |
| What's on | Events on the coming days from Visit Rovaniemi's calendar: name, date, place and a link to each event's page |
| Sights and nature | Museums, landmarks and viewpoints near you on a map with credited photos (Wikidata, Wikimedia Commons); national parks and reserves within reach (SYKE); ski areas with km of runs and lifts (OpenSkiMap); measured lake and river ice (SYKE) |
| Getting around | The next city buses in Rovaniemi and coaches and trains between Lapland towns (Digitransit); roads, weather warnings and the line 8 bus right now |
| All of Lapland | Right now in 20 towns and resorts, from Kemi to Utsjoki: road camera, temperature, daylight or polar night, the next train; how busy each town is by month (Visit Finland) |
| A business | The best matches with **Ask the owner**, every fact linked to its own page, and the booking moving from Asked to Credit; a business we do not ask for you gets **Book** on its own booking page |

<p align="center">
  <img src="docs/readme/chat-cards-travel.jpg" alt="FindLand travel cards in the chat: the aurora tonight with a heat map over Lapland, a plan for the stay with live prices and free places, Rovaniemi right now through the Santa Claus Village road camera, and flights and trains from London" width="100%">
</p>

<p align="center">
  <img src="docs/readme/chat-cards.png" alt="FindLand cards in the chat: a ranked list with Ask the owner, a business with sourced facts and times, a booking that reached Credit" width="100%">
</p>

## The owner's side

The owner's phone rings, and the same request arrives by email with one tap to answer: yes, no, or another time.
Everything shows live on [findland.app/live](https://findland.app/live): the call with its transcript, the browser
filling a web form, the cancel window and the fee leaving the CREEM wallet.

<table>
<tr>
<td width="38%" valign="top"><img src="docs/readme/owner-email.png" alt="The request email: the time, the business, the guest, and one button to answer" width="100%"></td>
<td width="62%" valign="top"><a href="https://findland.app/live"><img src="docs/screens/live-map.png" alt="The owner's live panel: the town map, what is happening, the booking timeline with the phone call" width="100%"></a></td>
</tr>
</table>

## How we use Keenable

Keenable is how Findland knows a business exists and what it sells. Nothing is typed in by hand.

| | Today |
|---|---|
| **Find** | Keenable Search finds a business's own website from a name or a need ("husky safari Rovaniemi") |
| **Read** | Keenable Fetch reads the right pages into a typed profile: offers, prices, hours, phone, how they take bookings |
| **Prove** | Every fact keeps a link to the page it came from. 9,300+ facts, all sourced |
| **Scale** | The same build ran over a whole town (846 businesses in Rovaniemi in one day), then over 19 more Lapland towns and resorts: 2,036 businesses in all |
| **Compare** | Keenable SELECT builds price tables across the town (15 husky safaris, €65 to €328) |
| **Stay true** | Keenable Monitors watch a page and update the profile when it changes. Shown live on our own demo business page, not run over the real businesses |
| **Answer** | "Do they take children under five?" is answered from the business's own site, read at that moment |

**Next:** type any town and get it built the same way. Rovaniemi took a day, and 19 more Lapland towns followed. Finland is a list of towns.
Time Machine keeps what a page said on the day of a booking, so a dispute has a record.

## How we use CREEM

CREEM is the wallet. A booking cannot be confirmed without it. Everything here runs in CREEM test mode: no real money moves.

| | Today |
|---|---|
| **Credits** | Each business has a prepaid balance held in CREEM. We store no balance ourselves |
| **Top-up** | The owner buys a pack of 30, 75 or 150 credits through CREEM checkout |
| **Charge** | When the owner says yes, the fee is debited once, keyed by the booking, so it can never repeat |
| **Webhooks** | Signed CREEM webhooks update the wallet. Each event is handled once |
| **Empty wallet** | The business is paused and the assistant is told why. One top-up switches it back on |

<p align="center">
  <img src="docs/readme/creem-wallet.png" alt="The business's CREEM wallet: 30 credits, 1 credit is 1 euro, packs of 30, 75 or 150, the first 5 bookings free. Requests, questions and a no are free; a yes costs 3 euro; a booking over 150 euro costs 2%, up to 8 euro." width="100%">
</p>

## The business model: pay for the outcome

A business pays **only when it says yes to a booking**. Not for a listing, not for clicks, not for requests.

- **€3 per confirmed booking.** On a booking over €150 the fee is 2% of it instead, up to €8, in whole euros.
- **The first 5 bookings are free.** Every business we can reach is bookable from day one, before it has ever
  heard of us. After five, the owner claims the profile and tops up to keep receiving them.
- **The guest pays the business directly**, as they do today. We never touch that money.

Why an owner says yes to this: the same husky safari sold through a tour reseller costs the farm 20 to 30% of
the price, about €30 to €45 on a €150 ride
([Arival, July 2025](https://arival.travel/article/getyourguide-commission-increasing-for-some-operators)).
Here it costs €3, and only after the owner agreed to the booking.

## Why it matters

Assistants are becoming how people plan trips and get things done. Everything with an API is already within
their reach. The physical economy is not: the farm, the sauna, the plumber, the restaurant with a phone on the
wall. Findland turns a phone call, a web form or an email into one tool call. Tourism in Lapland is the first
market. The same rails work for any business that takes bookings by phone.

## What is real today

- Live at [findland.app](https://findland.app), with a public connector anyone can add.
- 2,036 businesses in 20 Lapland towns and resorts with sourced facts, 846 of them in Rovaniemi (the town files, as /map counts them). Search answers in under a second.
- Real phone calls with a speech to speech voice (Gemini 4 Live), a browser that fills web forms, and email.
- Real CREEM credits, checkout and webhooks, in test mode.
- Every FindLand tool in one connector (34 today: 29 for everyone and 5 for the team pass and the Findland Pass, listed in the [server card](https://mcp.findland.app/mcp/server-card)), live data with no key: NOAA's aurora oval every 5 minutes, Fintraffic trains and
  road cameras, MET Norway and FMI weather, Kiwi.com flight prices, operators' own booking calendars.
- Demo mode: every request is answered by our team. No real business has been contacted.

## Day two in detail

The table at the top, item by item: what works where across the 20 towns, and what we fixed.

- **Any of the 20 towns:** businesses and booking requests, the town right now (road camera, temperature, daylight
  or polar night, the next train, snow depth), the weather, how busy the town is by month, coaches and trains between
  towns, sights, national parks, ski areas and lake ice. Another town's events link to its own events page.
- **Rovaniemi first:** picks, price comparisons, price history, weekend plans, travellers' tips, dark sky spots, free
  outdoor places, roads and warnings, city buses and trips from abroad. Asked about another town, each says so and
  answers with what FindLand holds there (its businesses, its weather, its sights, the town right now, its nearest
  airport). A Rovaniemi answer is never passed off as another town's.
- **New open data, each credited:** coaches and trains (Digitransit), ski areas (OpenSkiMap, ODbL), lake ice (SYKE),
  hotel nights by town (Visit Finland and Statistics Finland, CC BY 4.0), snow depth (FMI), airport bus and taxi pages
  (Finavia).
- **Safer answers:** a tour's stated age limit is respected, and a baby is never priced as an adult or sent on a
  snowmobile safari the operator does not say suits small children. Dark sky spots are offered only within 120 km.
  A second cloud forecast (MET Norway) is read, and the answer says when the two disagree. Holiday opening hours are
  never guessed. A search for a town returns only that town. A price read on another tour's page is flagged and left
  out of the cheapest and the median.
- **Businesses' own words stay theirs:** the full copies of 24 home pages left this repository; the `/copy` pages show
  only the short facts we matched.
- **No payment tool reaches an assistant:** the connector refuses any app tool whose name moves money. The Findland
  Pass check is offered, and its code is never logged or kept.
- **Honest numbers:** `/stats` no longer counts an assistant's server address as a person.

## Search pages

Travellers ask a search engine before they ask an assistant. FindLand answers those questions with one page per
question, written from the data it already holds, so every number on the page carries its source and the time it was read.

| Step | How |
|---|---|
| **Pick a question** | The words people type ("husky safari Rovaniemi price"), one page each, at `/rovaniemi/<topic>` |
| **Fill it from our data** | Prices from the operators' own pages, tags with the sentence they came from, traveller tips with their links |
| **Hold a floor** | A page with fewer than 5 sourced facts is not published |
| **Check** | One command per page: `node scripts/seo/check-page.mjs /rovaniemi/<topic>` |
| **Publish** | A new page is one new folder. It is built with the deploy, and the sitemap lists it by itself |

Live: [Husky safari in Rovaniemi](https://findland.app/rovaniemi/husky-safaris), 15 tours from 10 operators, each price read on the operator's own page.
The page kit is `src/seo/kit.ts` and the rules are in [docs/SEO-PAGES.md](docs/SEO-PAGES.md).

## Built with

**Sponsors:** [Keenable](https://keenable.ai) (search, fetch, SELECT, Monitors, Time Machine) and
[CREEM](https://creem.io) (credits, checkout, webhooks, test mode).

**Models and services:** Gemini 4 Live for the phone voice, Claude for reading answers and for the coding agents
that wrote most of the code, Twilio for the phone line, Next.js on Vercel, Upstash Redis, the MCP Python SDK on
Railway, boat for the cloud browser, Resend for email. Open-source libraries are listed in
[`package.json`](package.json) and [`mcp-server/pyproject.toml`](mcp-server/pyproject.toml).

**Travel guides:** the 97 guides at [`/guides`](https://findland.app/guides) were researched and written by Daniel with the seo-engine (source: [unison-labs-ai/seo-engine](https://github.com/unison-labs-ai/seo-engine) pull request 32). We added the pages, the brand look and the source checks.

**Videos:** the short videos and the 20 second booking demo are made with code in [`video/`](video) (Remotion, OpenAI text to speech, NASA night lights, Wikimedia photos). The files are in [`video/out/`](video/out). It is its own project, outside the site's build.

**Built during the event:** the first commit is 3 December 2026, 10:31 Finnish time. One part existed before:
the voice bridge in [`voice-bridge/`](voice-bridge) is adapted from our own earlier voice work and reused with
the organisers' permission. Its [README](voice-bridge/README.md) lists what was kept and what changed today.

**Adapted from Atlas:** three connector tools (`get_there`, `local_conditions`, `plan_weekend`, code in
[`src/atlas/`](src/atlas)) reuse parts of the owner's earlier travel app [Atlas](https://github.com/patrick25076/atlas)
from October 2026, with the organisers' permission: the guarded Kiwi.com flight search, the sunrise maths, the
Wikivoyage listing reader and the shape of the day plan. No Atlas key, database or stored data service is used.
Data credits: flight quotes from Kiwi.com's public MCP server; train times from Fintraffic / digitraffic.fi
(CC BY 4.0); weather from MET Norway (CC BY 4.0 and NLOD 2.0); sights and places to eat from Wikivoyage (CC BY-SA
4.0); public holidays from Nager.Date; usual temperatures from NASA POWER (open data, credit NASA
POWER); the airport bus from the operator's own pages.

## Where it stands

- No paying customers yet. CREEM runs in test mode and live payments are not switched on.
- Booking requests are answered by our team: no real business is contacted.
- Rovaniemi only: picks, price comparisons and history, weekend plans, travellers' tips, dark sky spots, free outdoor places, roads and warnings, city buses, trips from abroad. Asked about another town, they say so and answer with what FindLand holds there (its businesses, weather, sights, parks, the town right now, its nearest airport).
- The booking run on a real site is for the team only.
- The 97 guides are files in the repository, not a live content system.
- Today's usage is small and mostly our own testing; see [findland.app/stats](https://findland.app/stats).

## For engineers

[The long version, with every number and file](docs/README-engineering.md) · [Architecture](docs/ARCHITECTURE.md) · [How four people and a team of coding agents built it in a day](docs/HOW-WE-BUILT-IT.md) · [Demo script](DEMO.md) · [Rules for coding agents](AGENTS.md)

```sh
pnpm install && pnpm dev     # runs on fakes when keys are missing
pnpm check                   # type check and build
```

Data: each business's own website (via Keenable), © OpenStreetMap contributors, the Finnish company register
(PRH), Statistics Finland via Aura, Lipas, Fintraffic Digitraffic (trains, road cameras, road weather, CC BY 4.0),
the Finnish Meteorological Institute, MET Norway, NOAA SWPC, NASA GIBS, Kiwi.com, Wikivoyage.

**Data and answers.** FindLand reads open data and businesses' own pages, and shows each fact with its source and
the time it was read. Sources can be wrong, late or change without notice, and an assistant can misread them. Treat
every answer as information to check with the business or the official source before you rely on it. Ice, road,
weather and aurora readings are measurements at one place and time, never a safety promise. A booking is between the
traveller and the business. The code is provided as is, without warranty, under the MIT licence.

The business files for the Lapland towns outside Rovaniemi (`data/towns/<town>.merged.json`) are built from
OpenStreetMap contributors (ODbL), the Finnish Patent and Registration Office company register (PRH, CC BY 4.0) and
each business's own website. The resort and town guides were used only to find names and websites; none of their text
or photos is copied.

The code is MIT. Data keeps its own licence: OpenStreetMap (ODbL), Fintraffic Digitraffic, FMI, Lipas, PRH and
Statistics Finland (CC BY 4.0), MET Norway (CC BY 4.0, NLOD 2.0), Wikivoyage (CC BY-SA 4.0), NOAA (US public data),
SYKE and Metsähallitus protected areas and SYKE ice thickness (CC BY 4.0), Visit Finland and Statistics Finland
accommodation statistics (CC BY 4.0), Digitransit (CC BY 4.0, © Digitransit 2026), OpenSkiMap ski areas from
OpenStreetMap contributors (ODbL 1.0), Wikidata (CC0). Each Wikimedia Commons
photo is shown with its author and licence. Visit Rovaniemi events appear only as names, dates and links to their pages;
their text and photos stay theirs.
We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of
NASA's Earth Science Data and Information System (ESDIS). Live cameras play in their owners' own YouTube players
(City of Rovaniemi, Apukka Resort); nothing is copied or re-streamed.

<p align="center">
  <b>Patrick</b> · <b>Ioan</b> · <b>Travis</b> · <b>Daniel</b><br>
  Built in one day at Arctic Express 2026 with Keenable and CREEM.
</p>
