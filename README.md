<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/findland-wordmark-frost.svg">
    <img src="docs/brand/findland-wordmark-night.svg" alt="FindLand" width="360">
  </picture>
</p>

<p align="center"><b>Any AI assistant can book any local business, even the ones that only answer the phone.</b></p>

<p align="center">
  <a href="https://findland.app">findland.app</a> ·
  Connector: <code>https://mcp.findland.app/mcp</code> ·
  <a href="https://findland.app/live">Live map</a> ·
  <a href="https://findland.app/agents.md">For agents</a>
</p>

## The idea

Most small businesses in Finland take bookings by phone, email or a form on their own site. AI assistants can't
book them. FindLand can: the assistant asks, FindLand reaches the business the way it already works (a phone call,
its own web form, email or its booking link), and the answer comes back into the chat as a card. The guest pays the
business as today. The business pays a small fee only when it says yes.

## Try it

1. In Claude or ChatGPT, add a custom connector with the address `https://mcp.findland.app/mcp` (no sign-in).
2. Ask: "I'm in Rovaniemi and want to see the northern lights tomorrow at 21:00. Book something for 2."
3. You get ranked businesses as cards, every fact linked to the page it came from. Press **Ask the owner**.
4. The owner answers. The card moves from Asked to Yes to Credit, and links to a signed receipt.

## How a booking works

1. **Find.** `find_businesses` ranks places by how well they match what you asked, then the time you want, then
   whether they can take the booking now. Places are never sold: no business pays to rank higher.
2. **Check.** The owner's own rules (days, hours, party size, area) are checked before anything is sent.
3. **Ask.** FindLand reaches the business the way it takes bookings today: a voice agent phones the owner, a
   browser fills in the business's own web form, or the guest gets the business's own booking link (no fee).
   Email is not built yet: a business with an email address is reached by call or form when it has one.
4. **Answer.** The owner says yes, no, or offers another time. Another time comes back as a question in the chat.
5. **Cancel window.** After a yes, the guest has a short window to cancel. Then the fee is charged.
6. **Receipt.** Every step of a booking gets a receipt signed with FindLand's key (Ed25519), chained to the one
   before, at `mcp.findland.app/r/<id>`. Anyone can check the signature in the browser.

Every business we can reach is bookable from day one, claimed or not. The first 5 confirmed bookings of every
business are free. After that, its owner claims the listing and tops up to keep taking requests.

## What a business pays

**€3 per confirmed booking.** On bookings over €150, 2% of the booking, up to €8. The owner sees the exact fee
before saying yes. The first 5 bookings are free. Nothing for requests, questions or bookings the business
declines. Credits are prepaid in packs of 30, 75 or 150 through CREEM.

For comparison: a tour marketplace takes 20 to 30% (€30 to €45 on a €150 husky ride), a beauty marketplace 30 to
35% of a new client's first visit, and a paid lead for a plumber costs around €46 whether or not it becomes a job.

## What runs where

| Part | Address | Code | What it does |
|---|---|---|---|
| The app | https://findland.app | `src/` (Next.js on Vercel) | Business profiles, the booking flow, owner pages, the CREEM wallet, the town map, its own MCP at `/api/mcp` |
| The connector | https://mcp.findland.app/mcp | `mcp-server/` (Python on Railway) | What assistants add: ranking, owner rules, in-chat cards (MCP Apps), signed receipts. See `mcp-server/README.md` |
| Phone calls | https://voice.findland.app | `voice/`, `voice-live/` | The voice agent that phones the owner (Twilio). It says it is an AI assistant calling for a customer |
| Web forms | | `browser/` | Fills in a business's own booking form in a real browser. No CAPTCHA is ever solved |
| Town data | | `data/`, `scripts/town/` | Every business in Rovaniemi, built from its own website |

**Keenable** reads each business's own website (search and page fetch) into a profile where every fact has its
source. A Monitor updates the profile when the page changes, and Time Machine compares kept copies, so a card can
say what has stayed the same for months. **CREEM** holds each business's prepaid wallet: checkout to top up, a
hold on yes, one charge after the cancel window, and a webhook back to the app.

## Live

- App, town map and owner pages: https://findland.app (map at [/live](https://findland.app/live), chat at [/chat](https://findland.app/chat))
- Connector for Claude and ChatGPT: `https://mcp.findland.app/mcp`
- Our demo businesses: https://findland.app/kuura-aurora-tours and https://findland.app/demo-business

## What is real and what is demo

- Real: Keenable search, fetch, Monitors and Time Machine; the CREEM wallet, checkout and webhook; the booking
  flow; the phone call through Twilio; both MCP servers; the signed receipts.
- Demo: payments run in CREEM test mode. Outreach runs in demo mode (`OUTREACH_MODE=demo`, the default): no real
  business is phoned, emailed or sent a form. The call goes to a teammate's phone and the form is our own demo
  form, and the booking, the log and the card say so. The businesses that take bookings on stage are ours: Kuura
  Aurora Tours (its page says the FindLand team runs it for demonstrations), and Koski Plumbing and Koski Sauna
  Repair, both named "Findland demo business". A teammate plays the owner.
- `DEMO.md` lists every step that is still faked, under "Mocked right now".

## Run it

```sh
pnpm install
pnpm dev                 # the app on http://localhost:3000, with fakes when keys are missing
pnpm check               # typecheck and build

cd mcp-server
uv sync
make dev                 # the connector on http://localhost:8080/mcp, against the live app
make check && make evals # lint, types, tests, ranking cases
```

Secrets go in `.env.local` (names in `.env.example`). Every outside service has a fake, so the app runs without a
network.

## Before the event

Nothing. The first commit of this repo is 3 December 2026, 10:31 Finnish time. The open-source libraries we use
are listed in `package.json` and `mcp-server/pyproject.toml`.

## Data sources and credits

- Places on the town map: © OpenStreetMap contributors, Open Database License (ODbL) 1.0,
  https://www.openstreetmap.org/copyright. Fetched once through the Overpass API on 3 December 2026 and saved
  in `data/osm/rovaniemi-osm-2026-12-03.json` (633 named places in Rovaniemi). `pnpm town:osm rovaniemi` turns
  the business-like ones into information-only doors. Every fact links to its OpenStreetMap element.
- The 82 richer doors in `data/towns/rovaniemi.json`: read from each business's own website with Keenable
  search and page fetch. Every fact links to the page it was read from.
- Positions of doors that are not matched to an OpenStreetMap place: Nominatim search, data © OpenStreetMap
  contributors, ODbL 1.0.
- Map background on /live: OpenFreeMap tiles, © OpenMapTiles, data © OpenStreetMap contributors.
- "Registered company since YEAR, status active" on a business card: the Finnish Patent and Registration Office
  (PRH) open data, YTJ company API v3, https://avoindata.prh.fi/opendata-ytj-api/v3, Creative Commons Attribution
  4.0 (CC BY 4.0). Looked up only by a business ID (Y-tunnus) that the business prints on its own site, never by
  name search. Each line links to the company's entry at https://tietopalvelu.ytj.fi. 11 of the 82 Rovaniemi
  doors have it (3 December 2026); rerun with `pnpm dlx tsx --env-file-if-exists=.env.local scripts/town/registered.ts rovaniemi`.
- The connector (`mcp-server/`) adds the PRH register entry when a business's legal or trade name matches
  exactly (never a "not found" claim), and the weather forecast for the asked time from the Finnish
  Meteorological Institute through Aura. Both CC BY 4.0, each with its source and read time on the card.
- Town numbers (residents, registered companies, hotel nights for the latest month and the share from abroad):
  [Aura](https://github.com/trotor/aura) by Futuai, the open MCP server for Finnish public data at
  https://aura.futuai.fi/mcp (code MIT, no key). Aura names the source and licence of each number, and we show
  them as given: Statistics Finland (Tilastokeskus) and PRH, CC BY 4.0. One quiet line on `/live`, JSON at
  `/api/town-facts` (`aura`). Kept in the shared store for a day. `AURA_FAKE=1` returns the numbers of 3 December 2026, marked `sample`.
- Public outdoor places (ski tracks, trails, ice rinks, bird towers, lean-to shelters, swimming spots):
  [Lipas](https://www.lipas.fi), the national register of sports and outdoor facilities (University of
  Jyväskylä), API https://api.lipas.fi/v2, CC BY 4.0. `pnpm town:lipas rovaniemi` writes
  `data/towns/rovaniemi.outdoor.json` (183 places on 3 December 2026). Information only, kind `outdoor`: not
  businesses, never claimable or bookable, kept apart from the doors. Each place links to its Lipas record.
  Assistants read them with the read-only tool `find_outdoor_places` on `/api/mcp`.

The "Tonight in Rovaniemi" strip (`/live`, `/chat`, JSON at `/api/tonight`) reads four open sources. No keys.
Each line on screen names its source and the time it was fetched. Each source is cached for 10 minutes.
When a source fails, its line is left out.

| What | Source | Licence |
|---|---|---|
| Train arrivals at Rovaniemi (station ROI) | [Digitraffic rail API](https://www.digitraffic.fi/en/railway-traffic/), Fintraffic | CC BY 4.0 |
| Cloud cover and temperature tonight | [Finnish Meteorological Institute open data](https://en.ilmatieteenlaitos.fi/open-data), Harmonie forecast | CC BY 4.0 |
| Northern lights right now (R-index, nearest station) | Finnish Meteorological Institute, [R-index file](https://space.fmi.fi/MIRACLE/RWC/data/r_index_latest_fi.json) | CC BY 4.0 |
| Northern lights forecast (planetary Kp) | [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/) | US public data |

Switch a source off with the env flag `TONIGHT_OFF` (for example `TONIGHT_OFF=trains,kp`; names: `trains`,
`sky`, `kp`, `rindex`) or for one request with `/api/tonight?off=trains`. `TONIGHT_FAKE=1` shows a fixed
sample, marked "sample", for work without a network.

Built in one day at Arctic Express 2026, Finland, with Keenable and CREEM.
