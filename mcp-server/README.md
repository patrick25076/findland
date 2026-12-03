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
| `/healthz` | health, mode, receipt key state |
| `/llms.txt`, `/mcp/server-card`, `/.well-known/ai-catalog.json` | discovery |
| `/.well-known/agent-card.json`, `POST /a2a` | read-only A2A 1.0 (find and read; no booking) |

## Tools

`find_businesses(query, town?, when?, party_size?)`, `get_business(id)`,
`request_booking(business_id, what, when, party_size, guest_name, idempotency_key?, area?)`, `get_booking(id)`,
`answer_offer(id, accept)`, `cancel_booking(id)`.

Every answer: a text that is complete on its own (first line the outcome, last line the mode), the envelope as JSON
text, and `structuredContent` (`{ok, type, mode, say, data, refusal, request_id}`). A refusal is a value: a code from
a closed list (`contracts.py`), the reason, the next step. A bad argument names the field, never its value.

- Ranking (`rank.py`): over the party limit is left out; then fits the time asked (Helsinki), then bookable now,
  then how reliably the owner answers, then a seeded shuffle of ties. Never by price, fee or wallet. Each result
  carries its reasons (fits the time, in the area, bookable now, answers fast, sourced facts, read how long ago).
- Owner rules (`rules.py`) are checked before a request is sent: time readable and not past, party, days, hours,
  area. Nothing reaches the owner when one breaks.
- Writes are never retried; a write whose answer was lost is `OUTCOME_UNKNOWN`, and sending the same arguments
  again is safe (the idempotency key is derived from the request). Reads retry once on a transport error.
- `answer_offer`: the FindLand app has no call to answer an owner's other time; accepting sends a new request at
  that time (its own documented next step), declining sends nothing.
- Receipts (`receipts.py`): one per booking state change, Ed25519-signed, chained by hash, naming the facts the
  booking relied on with their sources and read times. Kept in memory: lost on restart (a store is designed).

## Cards

One `card.html` draws three kinds from the envelope's `type`: `comparison` (find_businesses), `business`
(get_business) and `booking` (request_booking, answer_offer, cancel_booking), at `ui://findland/{kind}-v1.html`.
`get_booking` has no card: assistants poll it every 10 s and a card per poll would stack; instead the booking card
follows itself by calling `get_booking` every 6 s (at most 10 minutes) when the host lets a card call tools. Card
buttons send the person's own words with `ui/message` (the assistant confirms and calls the tool); nothing books
from a card. Styling is one token block at the top of `card.html`. Bump `VERSION` in `cards.py` on every card change.

## Configuration

| Variable | Default | |
|---|---|---|
| `FINDLAND_PUBLIC_URL` | `http://localhost:8080` (or `https://$RAILWAY_PUBLIC_DOMAIN`) | the one public address |
| `FINDLAND_UPSTREAM_MCP` | `https://findland.app/api/mcp` | the FindLand app's MCP |
| `FINDLAND_FIXTURE` | `0` | `1` answers from the sample businesses, no network |
| `FINDLAND_RECEIPT_KEY` | unset: a key is made at start (ephemeral) | base64 32-byte Ed25519 seed; set it in Railway, never commit it |
| `FINDLAND_UPSTREAM_TOKEN` | unset | a bearer for the FindLand app, if it ever needs one |
| `FINDLAND_READ_TIMEOUT` / `_WRITE_TIMEOUT` / `_HANDLER_TIMEOUT` | 25 / 25 / 50 s | upstream call < handler < host |

Railway: build from the `Dockerfile` (it reads `PORT`), health check path `/healthz`. No `railway.json`.

## Mode

Every answer says `live` or `fixture`. It is `fixture` with `FINDLAND_FIXTURE=1`, and also when every address a
result names is on the reserved `.example` domain (the FindLand app's sample businesses today).
