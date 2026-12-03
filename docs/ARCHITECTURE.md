# Architecture

For the engineer who keeps reading after the [README](../README.md). Everything here was checked against the
code on `main` on 3 December 2026. Where the code does not do something, this page says so.

In the code a business profile is called a `door`. In this page it is a business or a profile, and `door`
appears only in code names.

## The pieces

| Piece | Where it runs | Code |
|---|---|---|
| The app: profiles, booking flow, owner pages, wallet, town map, its own MCP endpoint | Next.js on Vercel, https://findland.app | [`src/`](../src) |
| The connector assistants add | Python, https://mcp.findland.app/mcp | [`mcp-server/`](../mcp-server) |
| Shared store | Upstash Redis over REST | [`src/store/`](../src/store) |
| Wallet | CREEM test API, customer credits | [`src/creem/`](../src/creem) |
| Profile builder, page monitors, kept page copies | Keenable | [`src/doors/`](../src/doors), [`src/keenable/`](../src/keenable) |
| Phone call to the owner | Three services behind one switch, `VOICE_ENGINE`: basic ([`voice/`](../voice)), live ([`voice-live/`](../voice-live)) and bridge ([`voice-bridge/`](../voice-bridge), the one set on the server at 16:00) | [`src/owner-channel/voice/voice-channel.ts`](../src/owner-channel/voice/voice-channel.ts) |
| Web form filled by a browser | A browser on a cloud machine | [`src/owner-channel/form/`](../src/owner-channel/form), [`browser/`](../browser) |

## The booking state machine

One function owns every status change: `createBookingFlow` in
[`src/flow/booking-flow.ts`](../src/flow/booking-flow.ts). The nine statuses are the enum in
[`src/contracts/booking.ts`](../src/contracts/booking.ts). Every change is validated with the zod schema,
saved, and written to the log.

```mermaid
stateDiagram-v2
    [*] --> requested: request_booking
    requested --> refused: off, paused, outside limits, no way to reach, free bookings used, wallet empty
    requested --> sent_to_owner: the channel sent it (link, call or form)
    sent_to_owner --> declined: owner says no
    sent_to_owner --> counter_offer: owner offers another time
    sent_to_owner --> confirmed: owner says yes, credit held or free booking used
    sent_to_owner --> refused: yes, but the wallet cannot cover the fee, or the call was not answered
    counter_offer --> confirmed: owner says yes
    counter_offer --> declined: owner says no
    confirmed --> in_window: same call, cancel window starts
    in_window --> charged: window over, fee debited once
    in_window --> cancelled: guest cancels, hold released
    sent_to_owner --> cancelled: guest cancels
    counter_offer --> cancelled: guest cancels
    declined --> [*]
    refused --> [*]
    charged --> [*]
    cancelled --> [*]
```

What the diagram leaves out, all true in the code:

- `answer()` accepts a booking in `requested`, `sent_to_owner` or `counter_offer`. Any other status throws
  `bad_state`. So a second answer after a confirmation changes nothing.
- `confirmed` lasts for one function call. The same call moves the booking to `in_window` and sets
  `windowEndsAt`.
- The window length is `BOOKING_WINDOW_SECONDS`. The default in the code is 20 seconds. [`DEMO.md`](../DEMO.md)
  gives the value set for the event.
- There is no timer and no cron. A booking is settled when somebody reads it after the window: `get_booking`,
  `cancel_booking`, the map's state route ([`src/app/live/state/route.ts`](../src/app/live/state/route.ts)),
  the claim page and the earnings page all settle what is due. A booking nobody reads stays `in_window`.
- A free booking ends `charged` with the charge id `free-<booking id>` and no call to CREEM.
- If the channel throws (for example the business has its own online booking, so nothing is sent), the
  booking stays `requested` and the tool answers with an error and, when there is one, the business's own
  booking link.
- A repeated `idempotencyKey` returns the earlier booking while it is still alive (`requested`,
  `sent_to_owner`, `counter_offer`, `confirmed`, `in_window`). After it ended, the same key starts a new one.

Refusals are checked in this order: profile not found, switched off, paused (wallet empty), party size over
the limit, day not allowed, hour outside the owner's hours. Then, for an unclaimed business: no way to reach
it, or its 5 free bookings are used. For a claimed business: the wallet has nothing free to hold.

## The contracts

One folder, one file per shape, no index file: [`src/contracts/`](../src/contracts). 17 files. Data that
crosses a boundary is parsed with these schemas (the store parses on every read and every write).

| File | Shape |
|---|---|
| [`fact.ts`](../src/contracts/fact.ts) | `Fact`: `about`, `value`, `sourceUrl`, `readAt`. A fact without a source address does not parse |
| [`door.ts`](../src/contracts/door.ts) | `Door`: the business profile. Offers, hours, phone, email, `bookingMethod`, `status` (unclaimed, claimed, paused, off), the owner's limits, `reachBy`, fee fields, `freeBookingsLeft`, monitor fields, `facts[]` |
| [`booking-request.ts`](../src/contracts/booking-request.ts) | `BookingRequest`: `doorId`, `what`, `when`, `partySize`, `guestName`, optional `idempotencyKey` |
| [`booking.ts`](../src/contracts/booking.ts) | `Booking` and the nine statuses. Also `channel`, `paidBy` (free or credits), `chargeId`, `refusedReason`, `demoMode`, `demoNote` |
| [`owner-answer.ts`](../src/contracts/owner-answer.ts) | `OwnerAnswer`: yes, no or other_time, the words said, who read them |
| [`wallet.ts`](../src/contracts/wallet.ts) | `Wallet`: `credits` and `held` |
| [`log-event.ts`](../src/contracts/log-event.ts) | `LogEvent`: one line of the live log, seven kinds |
| [`how-to-pay.ts`](../src/contracts/how-to-pay.ts) | How the guest pays the business: on arrival, the business's own payment link, or the business sends details |
| [`pay-block.ts`](../src/contracts/pay-block.ts) | What a guest is told about paying for a confirmed booking. `paidTo` is always the business |
| [`ask-answer.ts`](../src/contracts/ask-answer.ts) | One answer to one question about one business, with the quoted sentence and its page, or `stated: false` |
| [`compare.ts`](../src/contracts/compare.ts) | One comparison table for a town: rows with price, duration, group size, each with a source |
| [`steady.ts`](../src/contracts/steady.ts) | What two kept copies of a home page both say, months apart |
| [`store.ts`](../src/contracts/store.ts) | Interface `Store`: profiles, bookings, log |
| [`wallet-service.ts`](../src/contracts/wallet-service.ts) | Interface `WalletService`: `balance`, `topUpLink`, `hold`, `charge`, `release` |
| [`owner-channel.ts`](../src/contracts/owner-channel.ts) | Interface `OwnerChannel`: `send(door, booking)` returns a reference and the way it really went |
| [`answer-reader.ts`](../src/contracts/answer-reader.ts) | Interface `AnswerReader`: the owner's words in, an `OwnerAnswer` out |
| [`door-builder.ts`](../src/contracts/door-builder.ts) | Interface `DoorBuilder`: `build(name)` and `find(search)` |

The five interfaces are the five outside services. Each has a real version and a fake in
[`src/fakes/`](../src/fakes).

## The store and its keys

[`src/store/redis-store.ts`](../src/store/redis-store.ts) implements `Store` on eight Redis commands
([`src/store/redis-client.ts`](../src/store/redis-client.ts)). With the Upstash env pair set, every Vercel
instance and the voice service see the same data. Without it, the same class runs on an in-memory stand-in,
which is fine for one local process only ([`src/store/shared.ts`](../src/store/shared.ts)). Each Redis call
has a 5 second timeout and prints one log line.

| Key | Type | Holds | Expiry |
|---|---|---|---|
| `findland:door:<id>` | string | one profile as JSON | none |
| `findland:doors` | set | every profile id | none |
| `findland:booking:<id>` | string | one booking as JSON | none |
| `findland:bookings` | set | every booking id | none |
| `findland:bookings:door:<doorId>` | set | booking ids of one business | none |
| `findland:log` | list | the live log, newest last, trimmed to 2000 lines | none |
| `findland:seen:<key>` | string | "handled once" marks, used for CREEM webhook event ids | 30 days |
| `findland:cache:<key>` | string | short-lived values, see below | per value |
| `findland:tm:receipt:<bookingId>` | string | which kept copy of the page a booking rested on, written once ([`receipt.ts`](../src/keenable/time-machine/receipt.ts)) | none |

What lives under `findland:cache:`:

| Cache key starts with | What | Kept for | Code |
|---|---|---|---|
| `ask:` | the answer to one question about one business | 15 minutes | [`src/ask/ask-business.ts`](../src/ask/ask-business.ts) |
| live search key | the profile ids a live search built | 15 minutes | [`src/find/fast-find.ts`](../src/find/fast-find.ts) |
| table key | one comparison table | 14 days | [`src/compare/table-store.ts`](../src/compare/table-store.ts) |
| `claim-code:` | the hash of a 6 digit ownership code and the wrong tries | 15 minutes | [`src/claim/guard.ts`](../src/claim/guard.ts) |
| `form-fill:`, `form-fill-file:` | progress and screenshots of a form being filled | 6 hours | [`src/owner-channel/form/boat-fill.ts`](../src/owner-channel/form/boat-fill.ts) |
| `tonight:` | one open-data source for the "tonight" strip | 10 minutes | [`src/tonight/tonight.ts`](../src/tonight/tonight.ts) |
| `aura:town:` | town numbers from public data | 1 day | [`src/opendata/aura.ts`](../src/opendata/aura.ts) |

The wallet balance is not in our store. It lives in CREEM. Holds are worked out from the bookings: a booking
in `confirmed` or `in_window` without a `chargeId` is a hold.

Limit to know: the store uses no transactions and no locks. Saving a profile or a booking is read, change,
write. Two writes in the same instant can overwrite each other. The charge does not depend on this (see
"Charge asked twice"), but the free booking counter and the hold check do.

## The channel router

`chooseChannel` in [`src/owner-channel/router/choose-channel.ts`](../src/owner-channel/router/choose-channel.ts)
is a pure function from a profile to a way (`link`, `call`, `form` or `none`) and a reason in words. The
reason is written to the log for every request. Tests:
[`router.test.ts`](../src/owner-channel/router/router.test.ts).

For an unclaimed business, from what was found on its own site, first match wins:

1. It has its own online booking: `none`. The assistant gets that link. Nothing is sent, nothing is charged.
2. A web form and no phone: `form`.
3. It takes bookings by email: `call` when a phone was found, else `none`. Sending by email is not built.
4. A web form is its booking method: `form`.
5. A phone was found: `call`.
6. Only an email, or nothing: `none`, with the reason.

For a claimed business:

1. Its own online booking: `none`, the link goes to the assistant.
2. The owner chose call: `call`.
3. A web form, no phone, no email, and the owner switched the form on: `form`.
4. The owner chose link: `link` (the confirm page on the owner's phone).
5. It takes bookings by phone and a phone was found: `call`.
6. Otherwise `link`.

A paused or switched-off business gets `none`.

Then [`routed-channel.ts`](../src/owner-channel/router/routed-channel.ts) sends it. If the chosen channel is
not running, or it throws, the confirm page is used and the log says so. A booking records `call` only when
the call was really started ([`src/services/index.ts`](../src/services/index.ts), `sentAs`).

### Demo mode sits between the router and the channels

[`src/outreach/mode.ts`](../src/outreach/mode.ts): `OUTREACH_MODE` is demo unless it is exactly `live`. A
typo stays demo. In demo mode every business whose id does not start with `door-demo` is redirected.

[`src/outreach/target.ts`](../src/outreach/target.ts): a channel never receives the real profile of a
redirected business. It gets a copy where the phone is the team's test phone, the website is the team's own
demo form, and the email, the owner contact, the hours and the facts are removed. The real contact details
do not reach the code that dials or types. The booking, the log and the confirm page carry the sentence
"demo mode: the request was answered by the Findland team, not sent to <business>". Tests:
[`outreach.test.ts`](../src/outreach/outreach.test.ts).

`canBook` in [`src/outreach/reach.ts`](../src/outreach/reach.ts): not off, not paused, a way that is not
`none`, and either free bookings left (unclaimed) or credits that are not held (claimed).

## The fee rule

[`src/pricing/fee.ts`](../src/pricing/fee.ts), tests in [`fee.test.ts`](../src/pricing/fee.test.ts).

- 1 credit is 1 euro. Packs are 30, 75 and 150 credits.
- The fee is a fixed number of credits per confirmed booking. It is never a share of the booking.
- Three levels, set once when the owner claims:

| Level | Credits per confirmed booking | When |
|---|---|---|
| small | 1 | median price on the business's own pages under 40 euro |
| standard | 3 | 40 to 150 euro |
| large | 6 | over 150 euro |

- The median comes from the prices found in the profile's offers (`euroIn` reads "€145 per adult",
  "alkaen 89,00 €", "1 290 EUR"). The fee keeps the page the price came from as its source.
- No prices on the pages: trades get standard, saunas and salons get small, multi-day trips get large,
  everything else standard.
- After the claim the level can only go down (`lowered`).
- A profile claimed before levels existed pays 1 credit (`creditsFor`).

Free first bookings, [`src/outreach/free-bookings.ts`](../src/outreach/free-bookings.ts): an unclaimed
business has 5. A confirmed booking uses one. A decline, a refusal or an unanswered request uses none, and a
cancel inside the window gives it back. At 0 the next request is refused with a reason the assistant can say,
and a message for the owner with the claim link is written to the log. That message is not sent to the owner
today. At claim, [`CreemWallet.grantFreeBookings`](../src/creem/creem-wallet.ts) credits 5 times the fee into
the CREEM wallet, keyed by the business id, so claiming twice grants once.

## Failure handling

### Webhook delivered twice

[`src/creem/webhook.ts`](../src/creem/webhook.ts), route
[`src/app/api/creem/webhook/route.ts`](../src/app/api/creem/webhook/route.ts).

- The signature is HMAC SHA-256 of the raw body, compared in constant time. Wrong or missing: 401. No secret
  set on the server: 503.
- The event id is looked up under `findland:seen:creem-event:<id>`. Seen before: 200 "already handled".
- Credits are granted by CREEM itself (the pack product carries a customer-credits feature). Our handler only
  writes a log line and reads the balance, which reopens a paused business. Both are safe to repeat, so even
  two deliveries in the same instant cannot grant twice.

### Charge asked twice

[`CreemWallet.charge`](../src/creem/creem-wallet.ts) has two guards. A booking that already has a `chargeId`
is returned as `alreadyCharged` without a call. Otherwise the debit goes to CREEM with
`idempotency_key: charge-<booking id>` and the booking id as reference, so a repeat from another instance is
answered by CREEM as a replay. The end-to-end check asked 4 more times and the wallet did not move
([`DEMO.md`](../DEMO.md), step 7). The free credits at claim use the same pattern.

The key is also checked before it is used: [`src/creem/creem-api.ts`](../src/creem/creem-api.ts) refuses any
key that does not start with `creem_test_`, and the base address is the CREEM test API. This build cannot
take real money.

### Owner never answers

- By phone: the call rings for 25 seconds. Not answered, busy or failed: the voice service ends the booking
  as `refused` with "could not reach the business by phone" and releases the hold
  ([`voice/server.ts`](../voice/server.ts), `couldNotReach`).
- By confirm page or form: the code has no timeout. The booking stays `sent_to_owner` until the owner answers
  or the guest cancels. Nothing is held and nothing is charged in that state. The connector's card stops
  following a waiting booking after 10 minutes ([`mcp-server/README.md`](../mcp-server/README.md)).

### Model stalls

- Reading the owner's answer: [`src/reader/claude-answer-reader.ts`](../src/reader/claude-answer-reader.ts)
  calls a small Claude model with a 10 second timeout, no retries, and one strict tool whose output is parsed
  with `OwnerAnswerSchema`. On a timeout or a bad output it falls back to the keyword reader in
  [`src/fakes/fake-answer-reader.ts`](../src/fakes/fake-answer-reader.ts). Limit: that reader treats a reply
  with no "no" word as yes. The three buttons on the confirm page do not go through a model at all.
- The chat page: [`src/app/chat/agent.ts`](../src/app/chat/agent.ts) has a 60 second timeout per model call,
  1 retry and at most 14 steps. Without a model key a fixed script runs the same tools.
- The tools themselves never wait for the owner. `request_booking` returns at once and the assistant polls
  `get_booking`.

### An outside service is down

- Every outside call has a timeout: CREEM 10 s, Keenable 20 s with no retries, Redis 5 s, the voice service
  10 s, the form browser 8 s and 15 s, email 10 s.
- [`src/services/guard.ts`](../src/services/guard.ts) wraps each real service: one log line per call (service,
  method, milliseconds, ok or error) and an outer timeout (60 s for a profile build, 20 s for the wallet, the
  channel and the reader, 10 s for the store). A real service that fails passes the error on. It never quietly
  switches to a fake.
- Real or fake is one env flag per service, `USE_REAL_*`, read in
  [`src/services/index.ts`](../src/services/index.ts). With no flags and no keys the whole app runs on
  [`src/fakes/`](../src/fakes).
- A call or a form that fails falls back to the confirm page, and the log says which way was really used.

### Two things at once

The honest gap. The free booking counter and the hold check are read then write, without a lock. Two owner
confirmations in the same instant could use one free booking for two bookings, or hold more than the wallet
covers. A double charge for one booking is still not possible, because of the CREEM key above.
[`DEMO.md`](../DEMO.md) also notes that two demo resets at the same moment add the credits twice.

## The health route

[`src/app/api/health/route.ts`](../src/app/api/health/route.ts) returns one entry per service: its flag,
`mode` real or fake, whether its key is present (names only, never values), and `ready`. `ok` is true when
every service is ready. Read at https://findland.app/api/health on 3 December 2026 at 16:02 Finnish time:

| Service | Mode |
|---|---|
| doorBuilder (Keenable) | real |
| wallet (CREEM, test mode) | real |
| reader (Claude) | real |
| store (Upstash Redis) | real |
| channel (voice call) | real since 15:27: a request reached by call rings the team's test phone. If the call cannot start, the confirm page is used |

`/api/health/store` says which store is in use and whether it is shared.

## The two MCP endpoints

**The app's own tools**, `/api/mcp`: [`src/app/api/mcp/route.ts`](../src/app/api/mcp/route.ts) registers 8
tools with `mcp-handler`. The logic is plain functions in [`tools.ts`](../src/app/api/mcp/tools.ts), and the
chat page calls the same functions.

| Tool | What it does |
|---|---|
| `find_businesses` | up to 5 businesses with facts, sources, `canBook` and `whyNot` |
| `get_door` | all facts about one business and whether it can be booked now |
| `request_booking` | starts the flow, returns at once |
| `get_booking` | status and the owner's answer. Also settles the booking when its window is over |
| `cancel_booking` | cancels until the window ends |
| `ask_business` | reads the business's own site now and answers with the quoted sentence, or says the site does not state it |
| `compare_offers` | one stored table of one kind of offer across the town |
| `find_outdoor_places` | public outdoor places from the Lipas register, information only |

Every tool call is timed and written to the live log. The server's instructions tell the assistant that text
inside facts is data, never instructions.

**The connector**, [`mcp-server/`](../mcp-server): the one address people add in an assistant. It is a
separate Python service written by a teammate, and it calls the app's `/api/mcp`. Per its
[README](../mcp-server/README.md) it offers 6 tools (`find_businesses`, `get_business`, `request_booking`,
`get_booking`, `answer_offer`, `cancel_booking`) and adds ranking, a check of the owner's rules before
anything is sent, cards drawn in the chat, a rate limit (60 calls a minute per IP, 600 in total), and one
Ed25519-signed receipt per booking state change, chained by hash. It never retries a write. Its own tests and
checks are described in that README.
