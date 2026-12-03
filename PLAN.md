# Plan: Findland

Findland: any AI assistant can book a local business in Finland that only takes bookings by phone or email. The stage demo: a tourist asks their own ChatGPT or Claude, through our connector at mcp.findland.app, to book a husky safari in Rovaniemi. The assistant finds the farm and sends the request, the owner's phone rings with our voice assistant asking like a customer, he says yes, the booking is confirmed in the chat and one fee leaves the farm's CREEM wallet. The plan every person and every agent builds from. `DEMO.md` is the path, `tasks/` is the work.

## One line

Any AI assistant can book a local business that only takes bookings by phone or email. The business pays a
small fixed fee, only for bookings it confirms.

The big story for the pitch: assistants can read the whole web but cannot act in the physical economy, because
most small businesses have no booking system to plug into. We give each of them a door.

## Scope, updated 11:00 (from the team's one-pager)

- The product is for ANY business an assistant cannot book yet: plumbers and electricians, tours and venues,
  small shops. The pitch is wide. The demo is one service, end to end: a husky safari booked by phone call
  (decided 3 December, task husky2). The plumber ("leaking pipe, tomorrow 9:00") is the second example.
- Plumbers do not print prices (checked on real sites), so the plumber card shows services, area and hours,
  and the owner confirms the job. Nothing in the plumber demo depends on a price from the page.
- Built today, in this order: found (profile from the website, with sources and the business's own logo),
  bookable (request to the owner, confirm or decline or another time), billed on outcomes (one credit per
  confirmed booking from the CREEM wallet), bounded (log, refusal when the wallet is empty or the door is off).
- Stretch, only if the first four work by 13:30: kept true (a Keenable Monitor updates the profile when the
  page changes, task e1) and the owner's earnings screen with receipts (task e2).
- Said in the pitch, not built: WhatsApp, replies in plain words that edit the profile, missed demand,
  competitor watch, filtering unidentified agents.
- Time Machine is ON for our key since 11:30 (task t1). Old copies exist for most business home pages,
  not for every deep page.
- Before every Keenable fetch: strip trailing slashes and remove duplicate addresses. A duplicate makes the
  whole call fail with HTTP 400.

## The picture people remember

A map of the whole town. Every business is a dot, built from its own website by Keenable: green when an
assistant can book it (by call, by its web form, or through its own online booking link), grey when we found
no way to reach it yet. The headline says how many can be booked and how each is reached. The town is built in bulk
(task f1) and stored in the repo, so the map is instant. A booking made in Claude moves across this screen:
the dot pulses, the owner's phone gets the request, the countdown runs, one credit leaves the wallet.

## Addresses (live)

| What | Address |
|---|---|
| The app (map, chat, owner pages, health) | https://findland.app |
| THE CONNECTOR: the one address people add in Claude and ChatGPT (ranked cards, signed receipts) | https://mcp.findland.app/mcp |
| Behind the connector: the app's own tool endpoint. Keeps running, never given out as the connector. Keep tool names and shapes stable | https://findland.app/api/mcp |
| Voice service (runs on the cloud machine, port 8787, behind Caddy) | https://voice.findland.app |
| Demo business and its reset page | https://findland.app/demo-business and /demo-business/reset |

On Vercel `VOICE_AGENT_URL` is set to the voice address. `USE_REAL_VOICE` is NOT set: the channel router decides
per business whether a request goes by link, call or form. Do not switch every business to voice.

## How it works, start to finish

CHANGED 3 December 15:00 (project owner's decision, task open1): Findland is a customer channel for every
business. Any business we can reach is bookable from the first day, claimed or not. Where the steps below
say "unclaimed: not bookable", this block wins.

- CHANGED 16:10 (project owner, task husky2): in demo mode every booking request for a real business is a
  phone call to the team's test phone (`DEMO_ALL_CALLS`, on by default in demo mode, never in live mode).
  `canBook` is true for every business, nothing is held or refused because of the free bookings counter, and
  nothing is charged. The lines below describe live mode and demo mode with `DEMO_ALL_CALLS=off`.
- Reachable comes from what Keenable found: a phone (our voice assistant calls for the customer), the
  business's own web form (a browser fills it), or its own online booking system (the assistant gets that
  link, we send nothing and charge nothing). Email is found but sending by email is not built yet: the reason
  says so, and the request goes by call or form when there is one.
- Every business has 5 free confirmed bookings (`freeBookingsLeft` on the door). A confirmed booking uses one.
  Declined, cancelled and unanswered requests use none.
- After the fifth, the next request is held: the assistant gets a refusal it can explain, and the owner's
  message is "You have received 5 bookings through Findland; claim your profile and top up to keep receiving
  them" with the claim link. Claiming and topping up through CREEM work as before, and a claimed business pays
  the fee in credits.
- `canBook` is true when the business is reachable and (it has free bookings left, or it is claimed with credits).
- SAFETY SWITCH: `OUTREACH_MODE=demo` is the default and stays on today. In demo mode no real business is
  phoned, emailed or sent a form. The whole flow runs, but the contact is redirected: the call goes to
  OWNER_TEST_PHONE, the form is our own demo form, and the confirm page is answered by the team. The booking,
  the log, the card and the confirm page say "demo mode: the request was answered by the Findland team, not
  sent to <business>". Only doors whose id starts with `door-demo` (ours) are not redirected. Code:
  `src/outreach/`, proof: `src/outreach/outreach.test.ts`.

1. BUILD THE DOOR (Keenable). Someone names a business, or an assistant searches "husky safari Rovaniemi".
   Keenable searches and reads the business's own pages. We keep what it offers, prices, opening hours,
   phone, email, and how it takes bookings today. Every fact keeps the address of the page it came from.
   The door now exists as "unclaimed": visible, with sources, and bookable when it can be reached (5 free bookings).
2. THE OWNER CLAIMS IT (CREEM). The owner opens the claim link, proves it is theirs (code to the phone or
   email found on their own site), sets limits (largest group, days, hours), picks how requests reach them
   (link by SMS, or a phone call from our voice agent), and tops up a wallet through a CREEM checkout.
   One credit = one confirmed booking.
3. AN ASSISTANT ASKS (our MCP server). Inside Claude the assistant calls our tools: find businesses, read a
   door, request a booking. A reachable door with free bookings left accepts, and so does a claimed door with
   credits. A door with no way in, or with its free bookings used and no claim, answers with facts and the reason.
4. THE OWNER ANSWERS. The request reaches the owner the way they chose. They say yes, no, or another time.
   With the voice agent this is a real phone call: "A guest wants a husky safari for 2 on Friday at 10. Can
   you take it?" The answer goes back to the assistant.
5. WE CHARGE AFTER A SHORT WINDOW (CREEM). A confirmed booking holds one credit. If it is not cancelled
   within the window, the credit is taken, once, with the booking id as the repeat-safe key. Cancelled in
   time: the hold is released and the wallet does not move.
6. THE BOUNDARY HOLDS. Every tool call is logged and shown. Wallet empty, door switched off, or a request
   outside the owner's limits: the next request is refused, visibly.

## The decisions (made so nobody re-argues them at 14:00)

| Question | Decision | Why |
|---|---|---|
| Who pays? | The business, a fixed fee per confirmed booking, from a prepaid CREEM wallet | Clear buyer, and the wallet is CREEM credits doing real work |
| Percentage or fixed? | Fixed. Never a cut of the booking price | CREEM forbids marketplaces and merchant payouts. We sell software |
| Does the guest pay us? | Never. The guest pays the business as today | Keeps the guest's money out of CREEM entirely |
| Who can be booked? (3 Dec 15:00) | Every business we can reach, claimed or not. 5 free confirmed bookings each, then held until the owner claims and tops up | A customer channel for every business from day one. The map says how many can be booked, not how many claimed |
| Do we contact real businesses today? | No. `OUTREACH_MODE=demo`: the team answers, and every screen says so | Our phone provider does not allow automated calls to Finnish numbers and the event's rules ask for consent |
| Email as a way to reach a business | Not built yet. Said in the reason, call or form is used instead when there is one | Honest beats pretending |
| Is being listed free? | Yes. Position can never be bought | Supply grows, and the assistant can trust the results |
| First way to reach the owner | A confirm link on the owner's phone | Works on any network, done by 11:30 |
| Showpiece way | Our voice agent phones the owner | Businesses that only have a phone can still answer |
| Computer use | Not today. One line in the pitch as "next" | A third way to act is a third thing that can break |
| Which assistant in the demo | Claude, through the connector https://mcp.findland.app/mcp (the same address works in ChatGPT). Own chat page as fallback | One public address for every assistant |
| Verda | Dropped at 12:15. The owner's answer is read by Claude (task c3) | Team decision: one less thing to wire and pitch |
| boat challenge | Skip | Does not count for the train |

We sell booking software for a fixed fee per confirmed booking. The guest's money never passes through us.

## The pieces

```
Claude or ChatGPT ──> the connector  https://mcp.findland.app/mcp   (mcp-server/: ranked cards, signed receipts)
                                   │
                                   ▼
                              the app's tools  /api/mcp   find_businesses, get_door,
                                   │                      request_booking, get_booking, cancel_booking
                                   ▼
                    Booking flow (one state machine)   requested → sent_to_owner → confirmed | declined |
                      │            │           │       counter_offer → in_window → charged | cancelled | refused
        ┌─────────────┘            │           └──────────────┐
        ▼                          ▼                          ▼
  Door builder (Keenable)    Wallet (CREEM)            Owner channel
  search + read pages,       credit pack product,      1. confirm page on the phone
  facts with sources,        checkout, signed          2. voice call (Twilio + voice agent)
  how they take bookings     webhook, hold, charge,    answer read by a model on Verda
                             refuse when empty
        └──────────────── Live log: every tool call, wallet change and refusal, on one screen ──┘
```

- App: Next.js on Vercel (already rehearsed). One small store for doors, bookings and the log
  (Upstash Redis or Neon through Vercel, whichever A gets running in 10 minutes; in-memory fake first).
- The wallet's balance lives in CREEM (customer credits). Our side keeps only the holds.
- MCP: assistants connect to https://mcp.findland.app/mcp (`mcp-server/`), which calls the app's tools:
  `mcp-handler` in `src/app/api/mcp/route.ts`. A tool call must answer within 240 seconds, so
  `request_booking` returns at once with a booking id and "pending", and the assistant polls `get_booking`.
- Voice: a small separate service on the cloud machine behind `cloudflared`. Start from the smallest voice
  piece (Patrick knows where). Code only, no customer names, say in the README what existed before.
  If it does not talk in a browser by 13:30, the showpiece becomes a browser call or the confirm page.

## Who builds what

All code is built by Patrick's agents on the cloud machine, one agent per task file, each in its own work
folder. The other three do what agents cannot: Travis and Ioan go to the CREEM (10:30), Keenable (11:30) and
Verda (15:00) workshops with the questions from the plan, pick and test the three demo businesses, and try to
break the live demo after each checkpoint. Daniel owns the story: demo script, video, pitch, README, and one
real operator who agrees to be named. A teammate who wants a build task takes one: set `owner` to your name
and ship that change first.

| Wave | Tasks that run at the same time | Needs |
|---|---|---|
| 1 (now) | a2 booking flow, a3 MCP server, b1 door builder, c1 CREEM wallet, d1 owner pages | a1, done |
| 2 | s1 shared store (the live demo breaks without it), a5 wire real services, f1 town builder, d2 live map screen, b2 find and rank, d3 own chat page, c2 Verda answer reader, e2 owner earnings and card | wave 1 shipped |
| 3 | a4 voice call (hard stop 13:30), e1 kept true, t1 Time Machine trust line and receipt, then only fixes on the demo path | a2 and d1 working |

Shared shapes to write first (A, 30 minutes, then everyone builds against fakes):
`Fact { value, sourceUrl, readAt }`, `Door { id, name, town, offers[], hours, phone, email, bookingMethod,
status: unclaimed|claimed|paused|off, limits, facts[] }`, `BookingRequest { doorId, what, when, partySize,
guestName }`, `Booking { id, doorId, request, status, ownerAnswer?, windowEndsAt?, chargeId? }`,
`Wallet { doorId, credits, held }`, `LogEvent { at, kind, doorId?, bookingId?, text }`.

Each outside service gets one small interface with a fake: `DoorBuilder`, `WalletService`, `OwnerChannel`,
`AnswerReader`, `Store`.

## The day

| Time | Must be true |
|---|---|
| 10:00 | Repo exists, kit installed, empty page live on Vercel, contracts and fakes shipped |
| 10:30 | Travis at the CREEM workshop. Ask the two CREEM questions below |
| 11:30 | CHECKPOINT 1: in Claude (or our chat page), find, request, confirm on the phone page, charge, refuse. All on fakes, on the live address. Ioan at the Keenable workshop |
| 13:30 | CHECKPOINT 2: real Keenable doors for 3 businesses, real CREEM test wallet. Voice agent talks in a browser |
| 15:00 | Verda step in. Travis or Daniel at the Verda workshop for 15 minutes |
| 15:30 | FREEZE. Pin the live address to the last good version. Demo runs 3 times in a row |
| 16:30 | Video recorded and uploaded. README done (what it is, how both tools are used, what existed before, credits) |
| 17:30 | Submitted. Pitch rehearsed twice with a timer |

## The demo: four beats in 90 seconds

1. (15 s) "This husky farm takes bookings by phone. No assistant can book it." Name it: its door appears,
   every fact with its source. Keenable built it.
2. (35 s) In the tourist's own ChatGPT or Claude: "Book a husky safari in Rovaniemi for 2 on Saturday at 11."
   A phone on the table rings. Our voice assistant asks the owner like a customer. "Yes." The chat shows the
   confirmed booking.
3. (15 s) The window ends on screen. One credit leaves the wallet in CREEM.
4. (20 s) The wallet is now empty. The next request is refused. "The business pays only for bookings it
   confirms. When it stops paying, the door closes."

Rules for the demo:
- Three prepared businesses, tested ten times.
- The "owner" is a teammate. The phone that rings is not a Finnish number (Twilio blocks automated calls to
  Finland). Nothing is ever sent to a real business: in demo mode a request for one is answered by the team
  and labelled "demo mode" everywhere.
- The voice agent says in its first sentence that it is an AI assistant.
- Backup for every beat: the confirm page instead of the call, the 2-minute video instead of live.
- The cancelled booking (wallet does not move) goes in the video and the 3-minute version.

## What can go wrong, and the answer

| Risk | Answer |
|---|---|
| The connector inside Claude does not work by 11:30 | Our own chat page calls the same tools. Decide at 11:30, not later |
| Voice eats the afternoon | Hard stop 13:30. Confirm page is already the working path |
| Keenable misses contact details | Read the contact page too. Prepared businesses for the demo |
| CREEM webhook does not arrive on Vercel | `creem listen` against the dev machine first. Balance can also be read directly |
| Venue Wi-Fi | Hotspot. Live address pinned at 15:30. Video as last resort |
| Scope creep (computer use, WhatsApp, many towns) | Not today. Write it in `LATER.md` and move on |
