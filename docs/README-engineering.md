<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/findland-wordmark-frost.svg">
    <img src="brand/findland-wordmark-night.svg" alt="Findland" width="320">
  </picture>
</p>

<p align="center"><b>Any AI assistant can book a local business in Finland that only takes bookings by phone, email or a form.</b></p>

<p align="center"><a href="https://github.com/patrick25076/findland/releases/download/v1.0.0-film/findland-film.mp4"><b>▶ Watch the launch film</b></a> · <a href="https://github.com/patrick25076/findland/releases/tag/v1.0.0-film">release, source and credits</a></p>

<p align="center">
  <a href="https://findland.app">Add the connector to Claude or ChatGPT</a> (<code>https://mcp.findland.app/mcp</code>, no sign-in) ·
  <a href="https://findland.app/live">Watch bookings live</a>
</p>

<p align="center">
  If your network blocks the new domain, the same site is at
  <a href="https://findland-app.vercel.app">https://findland-app.vercel.app</a>
  (<a href="https://findland-app.vercel.app/live">live screen</a>).
</p>

[![The live map of Rovaniemi: every dot is a business built from its own website](screens/live-map.png)](https://findland.app/live)

A tourist asks Claude for a husky safari for two tomorrow morning. Findland finds Hankikoira Husky Farm from its
own website, and its voice assistant phones the owner and asks. The owner says yes, no, or offers another time,
and the answer comes back into the chat. The guest pays the farm as today. The farm pays Findland a fixed fee,
only when it says yes. (The farm is our own demo business. A business can also be asked through its own web form
or a link on the owner's phone.)

| A business card, every fact with its source | The owner's confirm page | The wallet after one charge | A refusal |
|---|---|---|---|
| [![card](screens/business-card.png)](screens/business-card.png) | [![confirm](screens/owner-confirm-phone.png)](screens/owner-confirm-phone.png) | [![wallet](screens/wallet-after-charge.png)](screens/wallet-after-charge.png) | [![refusal](screens/refusal-live.png)](screens/refusal-live.png) |

The map and the card were taken from https://findland.app on 3 December 2026 at 16:02 Finnish time. The log
on the map shows a phone call made one minute earlier: the owner's spoken answer, read as "another time". The
other three are from 15:20: one request to Koski Plumbing, another demo business of ours, confirmed on the phone
page, 3 credits debited in CREEM test mode (30 to 27), receipt in
[`docs/screens/earnings-receipt.png`](screens/earnings-receipt.png). The refusal is a request for 40 people
where the owner's limit is 8. There is no screen recording in the repo, only stills.

## The numbers

Counted on 3 December 2026 at 16:32 Finnish time. Refresh all of them with `node scripts/readme/count.mjs`
([`scripts/readme/count.mjs`](../scripts/readme/count.mjs)).

| What | Number | Where it comes from |
|---|---|---|
| Businesses found in Rovaniemi | 873 | the live map, [`/live/state`](https://findland.app/live/state) |
| Can be booked through an assistant | 634 with the contacts found for each: 183 by call, 85 by web form, 366 through their own online booking link. In demo mode the map counts all 873, because every request is answered by the Findland team | same. 17 more have only an email, and a request cannot go out by email yet |
| Profiles stored in the repo | 846, with 10,400 facts | [`data/towns/`](../data/towns) |
| Facts with a link to the page they came from | 10,400 of 10,400 | the schema refuses a fact without one: [`src/contracts/fact.ts`](../src/contracts/fact.ts) |
| Price comparisons across the town | 4 tables, 60 rows (husky 16, northern lights 16, reindeer 15, sauna 13) | [`data/compare/`](../data/compare) |
| Tasks | 53 task files: 50 done, 2 in progress, 1 cut | [`tasks/`](../tasks) |
| Commits | 314 since the first one at 10:31, 0 reverts | `git log` |
| Tests | 105 in the app (all pass), 154 pass and 1 skipped in the connector | `src/**/*.test.ts`, `make -C mcp-server check` |
| End-to-end check on the live site | 12 of 12 steps passed on run 3 of 3, at 13:40. 6 breaks found and fixed on the way | the table in [`DEMO.md`](../DEMO.md) |
| Building one profile from a name | 12 to 13 seconds the first time, 0.4 after | same check, step 3 |
| A search (`find_businesses`) | 0.6 to 0.8 seconds on the app, 1.0 through the connector | timed with curl from the cloud machine at 16:02 |

## How one booking works

```mermaid
sequenceDiagram
    actor Guest
    participant A as Assistant (Claude, ChatGPT)
    participant F as Findland
    participant O as Business owner
    participant C as CREEM
    Guest->>A: "A husky safari for two tomorrow morning, at Hankikoira Husky Farm"
    A->>F: find_businesses, then request_booking
    F->>F: check the owner's limits, free bookings left or credits in the wallet
    alt wallet empty, outside the limits, or no way to reach the business
        F-->>A: refused, with the reason in words
    else can be asked
        F->>O: a phone call from the voice assistant (or a web form, or a confirm link)
        O-->>F: yes, no, or another time
        F->>F: on yes, hold the fee and start the cancel window
        F-->>A: confirmed (get_booking)
        A-->>Guest: "Booked. You pay the farm directly."
        F->>C: window over: debit the fee once, keyed by the booking id
        C-->>F: signed webhook, new balance
    end
```

A cancel inside the window releases the hold and the wallet does not move. The first 5 confirmed bookings of a
business use no credits at all. Code: [`src/flow/booking-flow.ts`](../src/flow/booking-flow.ts), state diagram in
[`docs/ARCHITECTURE.md`](ARCHITECTURE.md).

## Where CREEM is the product

The wallet is not a table of ours with a payment button. The balance lives in CREEM, and a booking cannot be
confirmed without it.

| What CREEM does | How we use it | File |
|---|---|---|
| Products created from code | Three credit packs (30, 75, 150 euro), each with a customer-credits feature, created on first use | [`src/creem/creem-wallet.ts`](../src/creem/creem-wallet.ts) `packProductId` |
| Checkout | The owner tops up from the owner page and lands back on it | `topUpLink`, [`src/app/api/creem/top-up/route.ts`](../src/app/api/creem/top-up/route.ts) |
| Signed webhook | HMAC SHA-256 over the raw body, compared in constant time. An event id is handled once | [`src/creem/webhook.ts`](../src/creem/webhook.ts) |
| Customer credits as the wallet | One CREEM customer and one credits account per business. We read the balance from CREEM every time and store none | `accountIds`, `balance` |
| Hold, then a charge that cannot repeat | The hold is ours (a confirmed booking without a charge). The debit carries `idempotency_key: charge-<booking id>`, so a second ask is a replay | `hold`, `charge` |
| Refusal when empty | A wallet that cannot cover one booking pauses the business, and the next request is refused with the reason | `hold`, `setPaused`, [`src/flow/booking-flow.ts`](../src/flow/booking-flow.ts) |
| Free first bookings | Unclaimed: a counter of 5, no credits involved. At claim: 5 bookings' worth of credits granted in CREEM, keyed by the business, so claiming twice grants once | [`src/outreach/free-bookings.ts`](../src/outreach/free-bookings.ts), `grantFreeBookings` |
| Test mode | The client talks only to `test-api.creem.io` and refuses a key that does not start with `creem_test_` | [`src/creem/creem-api.ts`](../src/creem/creem-api.ts) |
| The fee per booking | €3 per confirmed booking; over €150, 2% of the booking up to €8, from the listed price times the party | [`src/pricing/fee.ts`](../src/pricing/fee.ts) |

Proof scripts that run against CREEM test mode: [`src/creem/proof.ts`](../src/creem/proof.ts),
[`src/creem/proof-fee.ts`](../src/creem/proof-fee.ts).

## Where Keenable is the product

Every business on the map exists because Keenable read its own website. There is no hand-written listing.

| What Keenable does | How we use it | File |
|---|---|---|
| Search | Find a business's own site from a name or a need ("husky safari Rovaniemi") | [`src/doors/keenable-door-builder.ts`](../src/doors/keenable-door-builder.ts) |
| Site search | Two searches inside that site for the contact and the prices pages | same file |
| Fetch with a schema | One typed read of those pages. Every value keeps the page it came from and the time it was read | [`src/keenable/client.ts`](../src/keenable/client.ts), [`src/contracts/fact.ts`](../src/contracts/fact.ts) |
| The whole town | The same build run over a list of kinds of business, saved in the repo so the map loads at once | [`src/town/build-town.ts`](../src/town/build-town.ts), [`scripts/town/build.ts`](../scripts/town/build.ts) |
| SELECT, the table tool | Discover tour operators we missed, and build one price table per kind of offer with evidence per field | [`scripts/tours/`](../scripts/tours), [`src/compare/build-table.ts`](../src/compare/build-table.ts) |
| Monitors | Watch a business's page. When Keenable reports a change, the offers on the profile are rewritten. Proven 3 of 3 on our demo page, 5 to 26 seconds | [`src/keenable/monitor/`](../src/keenable/monitor) |
| Time Machine | Compare two kept copies of a home page months apart. 24 of the first 82 profiles carry a "steady" line on their card | [`src/keenable/time-machine/steady.ts`](../src/keenable/time-machine/steady.ts), [`docs/time-machine/FINDINGS.md`](time-machine/FINDINGS.md) |
| Live answer | `ask_business`: one question, answered from the business's own pages read now. It counts only when the quoted sentence is really on the page | [`src/ask/ask-business.ts`](../src/ask/ask-business.ts) |

Two limits, stated here so nobody finds them later. A Monitor is started by a route call after a claim
(`/api/keenable/watch`), not by the claim itself. The Time Machine lines "on the web since" and "what the page
said when it was booked" are written and proven by script
([`src/keenable/time-machine/`](../src/keenable/time-machine)), but no page shows them yet.

## Why a business pays

**A fixed fee per confirmed booking: 3 euro for most businesses, 1 or 6 for cheap or expensive offers. The first
5 bookings are free. Nothing for requests, questions or bookings the owner declines.** Credits are prepaid in
packs of 30, 75 or 150 euro. The fee is never a share of the booking price, and the guest's money never passes
through us.

| The same booking elsewhere | What the business pays there | With Findland |
|---|---|---|
| A 150 euro husky ride sold through a tour reseller | 20 to 30% of the price, so 30 to 45 euro. GetYourGuide moved some operators from 20% to 30% in July 2025 ([Arival](https://arival.travel/article/getyourguide-commission-increasing-for-some-operators)) | 3 euro |
| A new client's first visit to a salon, 60 euro | 35% plus VAT, so 21 euro plus VAT ([Treatwell's price page](https://www.treatwell.co.uk/partners/pricing/)) | 3 euro |
| A plumbing job found through paid leads | About 57 dollars per lead in the US, whether or not the lead books ([Google Local Services Ads figures, February 2026](https://thevalleymarketinggroup.com/blog/google-local-service-ads-cost-per-lead-2026/)) | 3 euro, after the plumber said yes |

The euro amounts in the middle column are our arithmetic on the published rates.

## Architecture

```mermaid
flowchart LR
    A[Claude or ChatGPT] -->|MCP| M[Connector<br/>mcp.findland.app/mcp]
    M -->|MCP| T[App tools<br/>findland.app/api/mcp]
    T --> F[Booking flow<br/>one state machine]
    F --> S[(Store<br/>Upstash Redis)]
    F --> W[Wallet] --> CREEM[CREEM test API]
    F --> R[Channel router]
    R --> L[Confirm link<br/>on the owner's phone]
    R --> V[Phone call<br/>voice assistant]
    R --> B[Web form<br/>filled by a browser]
    T --> K[Profile builder] --> Keenable[Keenable]
    S --> Map[findland.app/live]
```

Assistants add one address, the connector ([`mcp-server/`](../mcp-server), Python, written by a teammate, see its
[README](../mcp-server/README.md)). It ranks, draws the cards in the chat, signs a receipt per booking step, and
calls the app's own tools. The app (Next.js on Vercel, [`src/`](../src)) owns profiles, the booking flow, the owner
pages, the wallet and the map. One router picks how a request reaches each business and logs why. Every outside
service sits behind an interface in [`src/contracts/`](../src/contracts) with a fake in [`src/fakes/`](../src/fakes).
More in [`docs/ARCHITECTURE.md`](ARCHITECTURE.md).

The tools the connector offers (read from its live `tools/list` today):

| Tool | What it does |
|---|---|
| `find_businesses` | Up to 5 businesses, best fit first, each fact with its source link. Position cannot be bought |
| `get_business` | All facts about one business, whether it can be asked now, its entry in the company register, the forecast for the asked time |
| `request_booking` | Asks the owner. Returns at once with a booking id |
| `get_booking` | The status and the owner's answer. Waits up to about 20 seconds for a change |
| `answer_offer` | The owner proposed another time: accept it or turn it down |
| `cancel_booking` | Cancels for the guest until the cancel window ends |

The app's own endpoint has 8 tools: the same flow under its own names, plus `ask_business`, `compare_offers` and
`find_outdoor_places` ([`src/app/api/mcp/route.ts`](../src/app/api/mcp/route.ts)).

## Built to not break

- **One contract folder.** 17 zod schemas and interfaces in [`src/contracts/`](../src/contracts), one file per
  shape. The store parses on every read and write.
- **Every outside service behind an interface, with a fake.** Keenable, CREEM, the owner channel, the answer
  reader and the store. With no keys the whole app runs on fakes ([`src/services/index.ts`](../src/services/index.ts)).
- **A health route that says real or fake per service.** [`/api/health`](https://findland.app/api/health). Today:
  all five services say real (read at 16:02 Finnish time): Keenable, CREEM, the phone channel, the reader and the store.
- **Charges that cannot repeat.** Keyed by booking id in CREEM. The end-to-end check asked 4 more times and the
  wallet did not move.
- **A switch that makes it impossible to contact a real business today.** `OUTREACH_MODE` is demo unless it is
  exactly `live`. In demo mode the code that dials or types never receives a real business's phone, email or
  form ([`src/outreach/target.ts`](../src/outreach/target.ts), 15 tests in
  [`src/outreach/outreach.test.ts`](../src/outreach/outreach.test.ts)).
- **A claim guard.** A real business's profile can be claimed only with a 6 digit code for the phone or email on
  its own site ([`src/claim/guard.ts`](../src/claim/guard.ts)).
- **Timeouts and one log line on every outside call.** [`src/services/guard.ts`](../src/services/guard.ts).
- **A check on every push.** GitHub runs typecheck and a full build for the app, and lint, strict types, tests
  and ranking cases for the connector ([`.github/workflows/`](../.github/workflows)). The app's 105 tests are run by
  hand, they are not in that check.

How four people and many coding agents shipped 314 commits to `main` in six hours without a revert:
[`docs/HOW-WE-BUILT-IT.md`](HOW-WE-BUILT-IT.md).

## What is real and what is not

- **Payments are CREEM test mode.** No real money can move: the client refuses a live key.
- **Four businesses are ours, for the demonstration:** Hankikoira Husky Farm, Kuura Aurora Tours, Koski Plumbing
  and Koski Sauna Repair. Each page says the Findland team runs
  it. A teammate plays the owner.
- **Real businesses are listed from their public pages and are never contacted.** In demo mode a request for a
  real business is answered by our team on the confirm page, and the booking, the log, the card and the page
  all say so. No real business has claimed a profile: the ownership code is made but not sent yet.
- **The phone call.** It is on at findland.app: `/api/health` says the channel is real, and a request to a
  business reached by call rings the team's test phone. Three voice services exist. The first one
  ([`voice/`](../voice), Twilio's own voice, the answer read by Claude) made three real calls today where the
  person said yes, then no, then another time ([`tasks/call1-real-phone-call.md`](../tasks/call1-real-phone-call.md)).
  The one set on the server now is the speech to speech bridge ([`voice-bridge/`](../voice-bridge),
  call.findland.app, whose health route says `engine: bridge`). What is measured on it
  ([`tasks/bridge2-self-tests-and-one-call.md`](../tasks/bridge2-self-tests-and-one-call.md)): one real call at
  15:42 was picked up, first audio 1.27 seconds after pickup, replies 0.95 and 0.83 seconds after the owner's
  last word, it spoke over him 0 times, and he hung up at 20 seconds before an answer was recorded. At 16:01 a
  call for Hankikoira Husky Farm through findland.app recorded the owner's spoken answer as "another time"
  (the log in the first picture). We have not yet seen a real call on the bridge end with a recorded yes. It
  speaks faster than we want: 2.8 to 3.1 words a second against a target of 2.2 to 2.8. Calls ring only the
  team's test phone and only for our demo businesses, in English only, and our phone provider does not allow
  automated calls to Finnish numbers.
- **The web form.** A browser on a cloud machine fills and sends our own demo forms, in about 16 to 18 seconds.
  It has never sent a real business's form.
- **Email.** On since 15:27: when a request goes to the confirm page, the link is also emailed, only ever to the
  team's test address, whatever address the business has. `/api/health` does not report email, so this line
  rests on the server settings. A business that has only an email address cannot be asked yet.
- **No timer settles a booking.** The charge happens when the booking is next read after the window. An owner
  who never answers a confirm link leaves the booking waiting, with nothing held.
- **The store has no locks.** Two confirmations in the same instant could share one free booking. A double
  charge is still not possible.
- **The end-to-end check** passed 12 of 12 on its third run. There were not yet two clean runs in a row.
- **What existed before the event.** [`voice-bridge/`](../voice-bridge) is adapted from the team's own earlier
  voice work, reused with the organisers' permission, and its [README](../voice-bridge/README.md) lists what was
  kept and what changed today. [`voice-live/`](../voice-live) started from the team's earlier small voice
  experiment, declared in its [README](../voice-live/README.md). Everything else was written during the event.
  The first commit is 3 December 2026, 10:31 Finnish time.
- [`DEMO.md`](../DEMO.md) keeps the full list under "Mocked right now".

## Run it

```sh
pnpm install
pnpm dev                                   # http://localhost:3000, on fakes when keys are missing
pnpm check                                 # typecheck and build, the same check GitHub runs
node --import tsx --test src/*/*.test.ts src/*/*/*.test.ts   # the app's tests
make -C mcp-server check                   # the connector: lint, types, tests (needs uv)
```

Secrets go in `.env.local`. The names are in [`.env.example`](../.env.example): `KEENABLE_API_KEY`,
`CREEM_TEST_API_KEY`, `CREEM_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, and
`OUTREACH_MODE` (leave it empty: demo). Each real service is switched on with its own `USE_REAL_*` flag.

## Data sources and credits

| What | Source | Licence |
|---|---|---|
| Business facts | Each business's own website, read with Keenable. Every fact links to its page | the businesses' own public pages |
| Places on the map, 633 named places fetched once on 3 December | © OpenStreetMap contributors, through the Overpass API. Saved in [`data/osm/`](../data/osm) | [ODbL 1.0](https://www.openstreetmap.org/copyright) |
| Map background | OpenFreeMap tiles, © OpenMapTiles, data © OpenStreetMap contributors | ODbL 1.0 |
| "Registered company since" line | Finnish Patent and Registration Office (PRH), [YTJ open data](https://avoindata.prh.fi/opendata-ytj-api/v3). Looked up only by a business ID the business prints on its own site | CC BY 4.0 |
| Town numbers (residents, companies, hotel nights) | Statistics Finland and PRH through [Aura](https://github.com/trotor/aura) by Futuai (code MIT) | CC BY 4.0 |
| 183 public outdoor places, information only | [Lipas](https://www.lipas.fi), University of Jyväskylä | CC BY 4.0 |
| Trains to Rovaniemi | [Digitraffic](https://www.digitraffic.fi/en/railway-traffic/), Fintraffic | CC BY 4.0 |
| Cloud cover, temperature, northern lights now | [Finnish Meteorological Institute open data](https://en.ilmatieteenlaitos.fi/open-data) | CC BY 4.0 |
| Northern lights forecast (Kp) | [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/) | US public data |

Open-source libraries are listed in [`package.json`](../package.json) and
[`mcp-server/pyproject.toml`](../mcp-server/pyproject.toml). Fonts: see
[`public/edition/assets/Font-Licenses.txt`](../public/edition/assets/Font-Licenses.txt). This repository is MIT
licensed, see [`LICENSE`](../LICENSE).

**The team**

- **Patrick** planned the tasks and ran the coding agents that wrote the app, the voice services and the town data.
- **Ioan** built the connector in `mcp-server/` (ranking, cards in the chat, signed receipts) and the brand.
- **Travis** took the CREEM questions to the workshop, picked and tested the demo businesses and tried to break the live demo.
- **Daniel** owns the story: the demo script, the video and the pitch.

Built in one day at Arctic Express 2026, Finland, with Keenable and CREEM.
