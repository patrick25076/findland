# FindLand MCP server

The MCP server assistants connect to. It owns the tools they see, FindLand's ranking and the in-chat cards. The
businesses, bookings and the CREEM wallet live in the FindLand app (Next.js on Vercel); this server reads and asks
through that app's own MCP at `https://findland.app/api/mcp`, as an MCP client.

## Run

```sh
uv sync                 # Python 3.12, mcp 2.3.0
make dev                # http://localhost:8080, against the FindLand app's live MCP
make dev-fixture        # same, on built-in sample businesses, no network
make check              # ruff, ruff format --check, mypy --strict, pytest
make evals              # the offline ranking cases (evals/ranking_cases.json)
make smoke URL=...      # reads only, against a running server: health, tools, a card, a search, a business
make up / make down     # Docker: docker compose up -d --build, on http://localhost:8080
make tunnel             # cloudflared quick tunnel to the compose server; prints the /mcp URL for a connector
```

Connect Claude (Settings > Connectors > Add custom connector) or ChatGPT (developer mode) to `<public url>/mcp`.
The server answers only its one public URL and localhost, so set `FINDLAND_PUBLIC_URL` to the address assistants
use (`make tunnel` does this for its own address).

## Addresses

| Path | What |
|---|---|
| `/mcp` | MCP, stateless Streamable HTTP, JSON answers, no sign-in |
| `/preview` | every card drawn in a sandboxed frame by a page that plays the host, with the text beside it |
| `/listing?site=...` | onboarding preview: the card assistants show for a business, from its website (read-only) |
| `/r/{id}` | a booking receipt; the page checks its Ed25519 signature in the browser (`/r/{id}.json` raw) |
| `/healthz` | health, mode, receipt key state (`ephemeral` or `set`), receipts store, commit |
| `/llms.txt`, `/mcp/server-card`, `/.well-known/ai-catalog.json` | discovery |
| `/.well-known/agent-card.json`, `POST /a2a` | read-only A2A 1.0 (find and read; no booking) |

## Tools

Every FindLand tool, at one address (`/mcp/server-card` lists them all). One question, one tool, one card.

| Group | Tools |
|---|---|
| Find and book | `find_businesses`, `get_business`, `recommend`, `compare_offers`, `ask_business`, `check_availability`, `get_availability`, `price_outlook`, `request_booking`, `get_booking`, `answer_offer`, `cancel_booking` |
| Booked for you in a cloud browser (team pass) | `book_for_me`, `get_booking_run`, `confirm_booking_run`, `cancel_booking_run` |
| A trip | `plan_weekend`, `get_there`, `local_conditions`, `local_tips` |
| The town now | `town_now`, `town_busy`, `town_signals`, `aurora_outlook`, `aurora_spot` |
| Out and about | `find_outdoor_places`, `whats_on`, `sights_near`, `nature_near`, `ski_areas`, `ice_near` |
| Getting around | `bus_route` (Rovaniemi city buses), `coach_route` (coaches and trains between Lapland towns) |

`towns.py` lists 20 towns and resorts (Rovaniemi, Levi, Ylläs, Saariselkä, Inari, Ivalo, Luosto, Pyhä, Sodankylä,
Kemi, Tornio, Kemijärvi, Muonio, Hetta, Kilpisjärvi, Utsjoki, Salla, Ranua, Pello, Posio) with their Finnish, Sámi
and Swedish spellings, nearest station, road camera and weather station.

Where each tool works today (checked with a Levi question to every tool, 4 December):

- **Any of the 20 towns:** `find_businesses`, `get_business`, `request_booking`, `town_now`, `local_conditions`,
  `town_busy`, `coach_route`, `sights_near`, `nature_near`, `ski_areas`, `ice_near`. `whats_on` reads Visit
  Rovaniemi's calendar and links any other town to its own events page.
- **Rovaniemi only for now:** `recommend`, `compare_offers`, `price_outlook`, `plan_weekend`, `get_there`,
  `local_tips`, `aurora_outlook`, `aurora_spot`, `town_signals`, `find_outdoor_places`, `bus_route` (city buses).
  Asked about one of the other 19 towns, each says so first and answers with what FindLand holds there (`THIN` in
  `tools.py`): picks, prices and comparisons give that town's businesses, a weekend plan its weather and daylight,
  tips its sights, outdoor places its national parks, roads and warnings the town right now, `aurora_spot` asks at the
  town's own position, `get_there` names its nearest airport. Asked about a place outside the 20, the first sentence
  says "FindLand holds this for Rovaniemi only for now, not Oulu." A place argument a tool has no field for is read
  from the tool's own schema, so an app tool that gains a `town` field later is covered with no change here.

The connector reads some open data itself (`townnow.py`, `fmi.py`, `events.py`, `sights.py`, `nature.py`,
`transit.py`, `coaches.py`, `ice.py`, `ski.py`, `stats.py`, bundled in `feeds.py`); the rest comes from the FindLand app's MCP. An app tool this server has no
name for yet is offered as it is, with the app's own hints, the minute it ships. Days in plain words ("Friday
morning") are read for searches and checks only; a booking request always needs the exact time.

Every answer: a text that is complete on its own in plain sentences (first line the outcome), the envelope as JSON
text, and `structuredContent` (`{ok, type, mode, say, data, refusal, request_id}`), published as every tool's
`outputSchema`. A refusal is a value: a code from a closed list (`contracts.py`), the reason, the next step. A bad
argument names the field, never its value. Next steps are this server's own words per status; the FindLand app's
free text never becomes an instruction, and an owner's reason is quoted as their words.

- Ranking (`rank.py`): over the party limit is left out; then how well a business matches the words asked (all of
  them in one offer or its name, some, none; glue words, counts, days, the town and generic words like see, experience
  and tour dropped, plurals folded, "northern lights", "aurora borealis" and "revontulet" read as one word), then
  fits the time asked (Helsinki), then bookable now, then how reliably the owner answers, then the FindLand app's
  own score (when it sends one) and order. The team's demo business is lifted by being bookable only when it
  matches every word asked. Never by price, fee or wallet. Each result carries its reasons (matches, fits the
  time, in the area, bookable now, answers fast, sourced facts, read how long ago).
- Owner rules (`rules.py`) are checked before a request is sent: time readable and not past, party, days, hours,
  area. Nothing reaches the owner when one breaks.
- Writes are never retried; a write whose answer was lost is `OUTCOME_UNKNOWN` with a next step per tool (send
  the same request again, or check with `get_booking` after a lost cancel). The idempotency key is derived from
  the request written one way (Helsinki time to the minute, names case and accent folded), plus the caller's key
  when given, plus a generation. For 15 minutes the same request (a second press, a reworded time, a retry after a
  lost answer) gets the same key and replays the booking it made while that booking is open. Once that booking is
  over (cancelled, declined, refused, charged), or after 15 minutes, the same request is a new one with a new key:
  the FindLand app answers any key it has seen with its old booking, so it is never reused for a fresh request.
  A reused caller key with other arguments is `KEY_REUSED`, and an answer for another request is never shown.
  Reads retry once on a transport error, never after a timeout. Each try is cut to what is left of the call's
  50 s, and a write starts only with 8 s left.
- Unclaimed businesses: whether a business can be booked is only the FindLand app's `canBook`. When it sends
  them, `claimed`, `reachBy`/`channel` (form, whatsapp, call, link) and a booking's `channel` and `charged` are
  read: an unclaimed door's booking card has three steps (Asked, Form sent / WhatsApp sent / Called, Yes) and says
  how the request reached it ("Sent to Apukka Resort through their booking form."). A door without these fields
  shows exactly as before.
- `answer_offer`: the FindLand app has no call to answer an owner's other time; accepting sends a new request at
  that time (its own documented next step), declining sends nothing.
- Receipts (`receipts.py`): one per booking state change, Ed25519-signed, chained by hash, naming the facts the
  booking relied on with their sources and read times. A receipt names the booking by a hash, never its id (the
  id alone can cancel it). Kept in memory, and in a file when `FINDLAND_RECEIPTS_PATH` is set. Without
  `FINDLAND_RECEIPT_KEY` the page says the key was made at start.
- Logs: one JSON line per tool call and one per call to the FindLand app (service, tool, ms, outcome, tries),
  each with a time and the call's `request_id`; never arguments, guest names or secrets.

## Finnish public data

`get_business` adds two facts from Finland's open data, each with its source, licence (CC BY 4.0) and read time,
shown in the card's paragraph and numbered notes like the business's own facts:

- The business register (PRH/YTJ): registered name, Business ID, registration date, and whether it is in
  liquidation, bankruptcy or re-organisation. Looked up by the business's name and town; it matches only an
  active company whose legal name or a registered trade name is that name (ignoring case, accents and "Oy").
  No exact match shows nothing (only `register: "not_found"` in structuredContent), and never stops a booking.
  Company data only: sole traders are not in that register, and no person's data is read.
- The weather forecast (Finnish Meteorological Institute) for the time asked (`when`): temperature, sky, wind.

Only a business's name, its town and a time are sent; never anything about a guest. Each lookup waits at most 4 s
(`FINDLAND_PUBLIC_DATA_WAIT`); slow or down means no extra facts, never an error. Answers are kept 30 minutes, the
same lookup running twice at once is one call, and calls are capped per minute. A search with a town and a time reads the forecast alongside the FindLand app's
search, and reads the register entries of the first three results, so opening one of them adds no wait. Sample
businesses (`.example`) and the team's demo business on findland.app get the forecast but no register lookup. `FINDLAND_PUBLIC_DATA=0` turns it off; fixture
mode uses a fake (`aura.FakeContext`).

The forecast comes through [Aura](https://github.com/trotor/aura) (MIT, by Futuai Oy), an MCP server for
Finland's open data at `https://aura.futuai.fi/mcp`, called as an MCP client (`query_source` on FMI's edited
point forecast). The register lookup uses the PRH search that Aura's catalogue lists (`prh-ytj-yrityshaku`), called
at `avoindata.prh.fi` directly, because Aura's `query_source` can only fetch that dataset's example search.

## Cards

One `card.html` draws every kind from the envelope's `type`, at `ui://findland/{kind}-v{VERSION}.html` (an older
version asked for gets the current card): `comparison`, `business`, `booking`, `aurora`, `places`, `now`, `trip`,
`plan`, `tips`, `weather`, `run`, `pick`, `spot`, `slots`, `price`, `table`, `answer` and `board`. The board
(`board.py`) is one card for many answers: a headline, tags, a map of numbered places, rows with links and credited
photos, and the sources. Each source fills what it has, and an app tool with no card of its own gets a board built
from any list of named things in its answer. A waiting booking card also follows itself by calling `get_booking`
every 6 s (at most 10 minutes) when the host lets a card call tools. Card buttons send the person's own words with `ui/message`
(the assistant confirms and calls the tool); nothing books from a card. Bump `VERSION` in `cards.py` on every card
change, and re-add the connector in each host after a bump.

## Limits

Every tool call that reaches the FindLand app counts against a per-IP limit (60 a minute, bursts of 20) and a total
(600 a minute); over it, the answer is the refusal `RATE_LIMITED` with the seconds to wait, and nothing is sent.
`/listing` has its own, lower limit (6 a minute per IP, 60 in total), answers 429 with `Retry-After`, keeps each
site's answer for 10 minutes, and refuses anything that is not an http(s) website address with 400. The client IP is
`X-Real-IP` (set by Railway's proxy); `X-Forwarded-For` is never read.

## Configuration

Every value is read once at start (`config.py`). A bad one stops the server with the variable's name, never its value.

| Variable | Default | What |
|---|---|---|
| `FINDLAND_PUBLIC_URL` | `https://$RAILWAY_PUBLIC_DOMAIN`, else `http://localhost:8080` | the one address assistants connect to; set it before adding a connector and never move it |
| `FINDLAND_ALLOWED_HOSTS` | none | more host names the server answers to, comma separated (the Railway domain is always added) |
| `FINDLAND_UPSTREAM_MCP` | `https://findland.app/api/mcp` | the FindLand app's MCP |
| `FINDLAND_UPSTREAM_TOKEN` | unset | a bearer for the FindLand app, if it ever needs one (secret) |
| `FINDLAND_FIXTURE` | `0` | `1` answers from the sample businesses, no network |
| `FINDLAND_RECEIPT_KEY` | unset: a key is made at start, `/healthz` says `ephemeral` | base64 of a 32-byte Ed25519 seed (secret) |
| `FINDLAND_RECEIPTS_PATH` | unset: memory only | a JSON-lines file receipts are kept in, e.g. `/data/receipts.jsonl` on a volume |
| `FINDLAND_TOOL_RATE` / `FINDLAND_TOOL_TOTAL` | 60 / 600 | tool calls a minute, per IP / in total |
| `FINDLAND_LISTING_RATE` / `FINDLAND_LISTING_TOTAL` | 6 / 60 | `/listing` lookups a minute, per IP / in total |
| `FINDLAND_PUBLIC_DATA` | `1` | `0` turns off the register and forecast facts |
| `FINDLAND_AURA_MCP` | `https://aura.futuai.fi/mcp` | Aura's MCP, for the forecast |
| `FINDLAND_PUBLIC_DATA_WAIT` | 4 s | the longest a business card waits for public data |
| `FINDLAND_READ_TIMEOUT` / `_WRITE_TIMEOUT` / `_HANDLER_TIMEOUT` | 10 / 20 / 50 s | one upstream try < the handler < the host; a write starts only with 8 s of the handler left |
| `DIGITRANSIT_KEY` | unset: `bus_route` and `coach_route` say the planner is off | Digitransit's subscription key (secret), from portal-api.digitransit.fi |
| `PORT` | 8080 | set by Railway |

Make a receipt key: `python3 -c "import os,base64;print(base64.b64encode(os.urandom(32)).decode())"`, paste it
straight into the Railway variable, and do not keep it anywhere else.

## Deploy on Railway

Not deployed yet. Settings for one service in the `findland` project:

1. New service from the GitHub repo `patrick25076/findland`, **Root Directory** `mcp-server`.
2. Builder: Dockerfile (found at `mcp-server/Dockerfile`; it starts uvicorn on `$PORT`). No start command needed.
3. Healthcheck path `/healthz`, timeout 300 s.
4. Networking: generate a domain, or add `mcp.findland.app`. Set `FINDLAND_PUBLIC_URL` to the address assistants
   will use before anyone adds a connector. With both a custom domain and the Railway one, list the second in
   `FINDLAND_ALLOWED_HOSTS` (the Railway domain is added on its own).
5. Variables: `FINDLAND_RECEIPT_KEY` (secret), `FINDLAND_UPSTREAM_MCP` if not the default.
6. Optional, receipts that survive a restart: attach a volume at `/data`, set
   `FINDLAND_RECEIPTS_PATH=/data/receipts.jsonl` and `RAILWAY_RUN_UID=0` (the image runs as a non-root user and
   Railway volumes are owned by root; without it the server stops at start and says so).
7. Watch paths: `mcp-server/**`, so a change elsewhere in the repo does not redeploy it.
8. After the deploy: `curl https://<domain>/healthz` shows `receipt_key: set`, then run the host checks below.

There is no `railway.json`: Railway's docs say Config as Code is deprecated and new services cannot opt into it.
`.railway/railway.ts` holds the same settings as Infrastructure as Code, written from the docs and not yet run.

## Check in a real host

Run `make up` then `make tunnel`; it prints `https://<random>.trycloudflare.com/mcp` to paste (or use the Railway
address). The address changes on every tunnel, so add the connector again each time.

Claude (web or desktop): Settings > Connectors > Add custom connector, paste the `/mcp` address, no auth. Open a new
chat, enable the connector, then:

- [ ] "Husky safari in Rovaniemi for 2 on Friday at 10": a comparison card, a numbered list, each row with the
  offer that matches the request and its price, and an Ask pill on every row.
- [ ] Press Ask: the chat gets "Ask <name> for the <offer>, <day> at <time>, for 2." from you; the pill reads
  Asked. The assistant books through FindLand, or gives the contact details of a business that cannot be asked.
- [ ] "Tell me about Northwind": a business card with its name beside its mark, the facts as one paragraph with
  numbered sources and read times (with the business register entry and the forecast when known), its offer with
  an Ask pill, and times inside the owner's hours.
- [ ] Say yes: a booking card with a big time, "Waiting for the owner.", two of five dots lit. It moves on its own
  when the host lets a card call tools; otherwise a quiet "Check again" asks the assistant to check, and every
  answer tells the assistant to keep checking until it is booked, declined or cancelled.
- [ ] "Did they answer?": get_booking draws the same card with the current status.
- [ ] A receipt link in the booking card's foot opens a page that says "Signature valid".
- [ ] Screenshot each card.

ChatGPT: turn on developer mode (in Settings, under Apps and Connectors; names may move), then create a connector with the `/mcp` address, no
auth. Run the same prompts. ChatGPT asks to confirm a tool that writes (request_booking, answer_offer,
cancel_booking): that is expected.

If a card does not draw: the answer's text is still complete. Check `/preview` on the same server first; a card
that draws there but not in the host is a host problem, not a server one.

## Mode

Every answer's `structuredContent.mode` says `live` or `fixture` (not in the text a person reads). It is `fixture` with `FINDLAND_FIXTURE=1`, and also when every address a
result names is on the reserved `.example` domain (the FindLand app's sample businesses today).

## Credits

- [Aura](https://github.com/trotor/aura), MIT licence, by Tero Rönkkö / Futuai Oy: Finland's open data over MCP.
  We call its public server for the weather forecast and used its catalogue to find the PRH search.
- Data: Finnish Patent and Registration Office (PRH), CC BY 4.0; Finnish Meteorological Institute (weather, snow,
  magnetometers), CC BY 4.0; Fintraffic Digitraffic, CC BY 4.0; NOAA SWPC (US public data); NASA GIBS imagery;
  SYKE and Metsähallitus protected areas, CC BY 4.0; SYKE ice thickness, CC BY 4.0; Visit Finland (Rudolf) and
  Statistics Finland accommodation statistics, CC BY 4.0; Digitransit, CC BY 4.0 (© Digitransit 2026, with the time
  read); OpenSkiMap ski areas from OpenStreetMap contributors, ODbL 1.0
  (one sight's position, Santa Park, is corrected from OpenStreetMap, ODbL; airport bus and taxi links go to
  Finavia's own airport pages) (`data/ski_lapland.json` is a derived
  database and is offered under ODbL 1.0 too, rebuilt with `python -m findland_mcp.ski_build`); Wikidata, CC0,
  and Wikimedia Commons photos, each shown with its author and licence; OpenStreetMap tiles, ODbL. Visit Rovaniemi
  events appear only as names, dates and links to their pages, read with a 5 s pause between pages as their
  robots.txt asks.
- [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk), MIT.
