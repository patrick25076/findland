# DEMO: the only path that matters

Work that is not on this path does not get built today. Full plan: `PLAN.md`.

## The 90 seconds: a husky safari, booked from the tourist's own assistant (decided 3 December, task husky2)

A tourist asks their own ChatGPT or Claude to book a husky safari in Rovaniemi. The assistant finds the farm
and sends the request, the owner's phone rings, he says yes, the chat shows the confirmed booking and one
fee leaves the farm's CREEM wallet. The business is Hankikoira Husky Farm (`door-demo-husky`, ours).

Before you start: switch "Stage calls" to ON at the top of https://findland.app/demo-business/reset (task safe1,
4 December). It is OFF by default and turns itself off after 30 minutes. While it is off no phone rings and the
farm answers "this demo business answers by phone during live demos only". Then press "Set wallet to 30 credits" in the first block of https://findland.app/demo-business/reset
(it also puts the farm back on phone call). Open https://findland.app/live on the big screen. The connector
https://mcp.findland.app/mcp is added in the assistant. The teammate who plays the owner holds the test phone.

| Beat | Seconds | Say | Do | What appears |
|---|---|---|---|---|
| 1 | 10 | "A husky farm near Rovaniemi. It takes bookings by phone. No assistant can book it." | Point at the map on /live | The farm's card: 2 hour husky safari €95 per person, hours, where it is, each fact with its source. "Requests reach this business by: call" |
| 2 | 15 | "I'm a tourist. I ask my own assistant." | Type in ChatGPT or Claude: "Book a husky safari in Rovaniemi for 2 people on Saturday at 11. My name is Anna." | `find_businesses`: Hankikoira Husky Farm first, then the real husky operators of the town. Then `request_booking`, status "sent to owner" |
| 3 | 30 | Nothing. Let the room hear the call. | The owner picks up the test phone and answers like a busy owner | The phone rings within about 5 seconds. Our voice assistant says it is an AI assistant calling for a customer, then gives one piece at a time: a two hour husky safari, Saturday 5 December at 11 AM, 2 people, the name Anna. The owner says yes |
| 4 | 15 | "He said yes on the phone. My assistant knows." | Ask the assistant "Is it confirmed?" if it has not said so | The chat shows the booking confirmed: €190 in total (2 x €95), pay on arrival by card or cash, free cancellation up to 24 hours before |
| 5 | 20 | "The farm pays only for the booking it confirmed. 3 euro, once." | Point at /live | The cancel window (30 seconds) ends on screen, the wallet goes from 30 to 27 credits, the log shows the CREEM charge |

Second way in, same farm (only if there is time): on the reset page flip "Reached by" to "its own web form",
ask for the same booking again, and /live shows a browser typing the request into the form on the farm's own
page (about 16 seconds). Flip it back to "phone call (default)" afterwards. Every reset does that too.

The refusal, if asked: "Empty the wallet" on the reset page, ask again, the request is refused.

Second example, a plumber (Koski Plumbing, `door-demo-business`): "I have a leaking pipe, can someone come
tomorrow at 9:00?" Same steps: the card with services, area and hours, the request to the owner, the
confirmation, one fee from the wallet. Plumbers print no prices, so there is no total in that booking.

Only if task e1 passed its proof three times: change a price on a page we control, the profile updates on
screen. (Keenable Monitor)

## Real businesses: a booking plan, never a call (project owner, 4 December, task safe1)

Since 4 December a request for a real business never rings a phone, fills a form or sends an email. The
connector answers at once with a booking plan, status `handoff`: how the business takes bookings, its own
booking page, phone, email and prices, each with its source. Only the team's demo businesses (`door-demo-*`)
can be called, on OWNER_TEST_PHONE, and only while "Stage calls" is ON. The section below describes the rule
of 3 December and no longer applies to the connector.

## Replaced on 4 December. Any business: in demo mode every request calls the team's phone (project owner, 3 December 16:10, task husky2)

Anyone who adds the connector and says "book me anything", or presses "Ask the owner" on any card, makes the
test phone ring. In demo mode (`OUTREACH_MODE` is not `live`, which is today) the rule `DEMO_ALL_CALLS` is on:
- Every real business has `canBook: true` and is reached by call, whatever was found for it: a phone, a form,
  only an email, its own online booking system, or nothing. Its own booking link is still shown.
- The call goes to OWNER_TEST_PHONE and nowhere else. No real number can be dialled: the channel is handed a
  copy of the business with only the team's phone on it (`src/outreach/target.ts`, tested).
- Never refused or held: the 5 free bookings counter does not block in demo mode. Nothing is charged.
- The result says `sentBy: "call"`, `demoMode: true`, and starts with "DEMO MODE, NOT A REAL BOOKING. This
  request was answered by the Findland team, not by <business>".
- Exceptions: the team's own demo businesses keep their own way in. The husky farm switched to "its own web
  form" goes by form, and an emptied wallet still refuses.
- Off switch: `DEMO_ALL_CALLS=off` on Vercel brings back the rules in the next section. The rule can never
  apply when `OUTREACH_MODE=live`.
- EVERY REQUEST RINGS THE PHONE. Search and read freely, but do not send test requests.

## A real business from the map, answered in demo mode (task open1, 3 December). Applies only with `DEMO_ALL_CALLS=off`

Step 2 can now use any reachable business on the map, not only ours. Every business has 5 free confirmed bookings.

1. On https://findland.app/live click a green dot, for example Polarised Tours (`door-polarisedtours-com`).
   The card says "Can be booked by a phone call from our voice assistant. 5 of 5 free bookings left" and
   "Demo mode: requests are answered by the Findland team, not sent to Polarised Tours".
2. In Claude: "Book a northern lights tour for 2 with Polarised Tours on Saturday at 20:00." The result carries
   `demoNote`, and Claude says it.
3. A teammate opens `https://findland.app/r/<booking id>`. The page says "Demo mode: this page is answered by
   the Findland team. Nothing was sent to Polarised Tours." Press Confirm.
4. The card's free bookings go down by one, the log says "free booking 1 of 5 used, nothing charged".
5. After 5 confirmed bookings the next request is refused with "held: ... has used its 5 free bookings", and
   the log shows the message for the owner with the claim link.

Nothing reaches the real business in any of these steps. `OUTREACH_MODE` is not set on Vercel, so it is demo.
Say on stage: "In demo mode our team answers. With consent, the same request is a phone call to the business."

## The fee, in one sentence

A fixed fee per confirmed booking, 3 euro for most businesses. Your first 5 bookings are free. Nothing for requests, questions or bookings you decline.

The amount is fixed per business at claim, from the prices found on its own site: 1, 3 or 6 euro (1 credit =
1 euro). Both demo businesses are on 3. The claim page and the owner pages say the same sentence.

## Live address

- Main address: https://findland.app (same app also on https://findland-app.vercel.app)
- Connector for Claude and ChatGPT: https://mcp.findland.app/mcp (ranked cards, signed receipts). This is the
  only address to add in an assistant. The app's own tool endpoint keeps running behind it.
- Last good version: (D fills this in after each checkpoint, and pins the main address to it at 15:30)

## Settings for the event

- `BOOKING_WINDOW_SECONDS` is 30 on Vercel production for the event, so the cancel window ends on stage in
  half a minute. It goes back to 300 afterwards.
- A booking keeps the way its request went (`channel`: link, call or form), and `get_booking` and
  `cancel_booking` return it. It says "call" only when the voice service started the call. The voice service
  on the cloud machine must be restarted once on the code from 3 December 12:30 or later: an older one drops
  `channel` from the booking when it writes the owner's answer.

## Prepared businesses (tested, with consent or played by a teammate)

1. Kuura Aurora Tours. Ours, not a real company: the last line of its page says the Findland team runs it for
   demonstrations. A teammate plays the owner. The business for a northern lights booking, a second tour example.
   - Door id: `door-demo-aurora`. Business page: https://findland.app/kuura-aurora-tours
   - Found by `find_businesses` for "northern lights" in Rovaniemi, first in the list, `canBook: true`.
     Offers: evening tour by minibus €89, snowshoe walk €109, photography tour €149, private tour €520.
   - Fee: 3 credits per confirmed booking. Limits: up to 8 people, every day, 7:00 to 24:00 (a 21:00 tour is accepted).
   - Reached by call. The phone that rings is always OWNER_TEST_PHONE, never another number. While
     `USE_REAL_VOICE=1` is not set on Vercel, the request goes to the confirm page instead and the booking says `channel: "link"`.
   - RESET BEFORE EACH RUN: open https://findland.app/demo-business/reset and press "Set wallet to 30 credits"
     in the second block (Kuura Aurora Tours). It writes the door again (claimed, limits, reach by call), cancels
     its open bookings and sets the wallet. "Empty the wallet" in the same block prepares the refusal.
     Without a browser: `POST https://findland.app/api/demo/reset` with `{"credits": 30, "doorId": "door-demo-aurora"}`.
   - Owner page: https://findland.app/claim/door-demo-aurora
2. Koski Plumbing (Findland demo business). Ours, not a real company. A teammate plays the owner.
   - Door id: `door-demo-business`. Business page: https://findland.app/demo-business
   - Found by `find_businesses` for "plumber" in Rovaniemi, first in the list, `canBook: true`. Offers: leak
     repair, drain cleaning. No northern lights tour and no husky safari any more: the husky farm (4) has those.
   - Fee: 3 credits per confirmed booking. Limits: up to 8 people, every day, 7:00 to 24:00.
   - The reset below also reads the page again, so a new offer on /demo-business is on the door after one reset.
   - Reset the wallet to 30 credits: open https://findland.app/demo-business/reset and press
     "Set wallet to 30 credits". It also cancels the door's open bookings and opens the door again.
   - Empty the wallet (for the refusal): same page, "Empty the wallet". "Leave one booking" sets 3 credits,
     so one booking is charged and the next is refused.
   - Same step without a browser: `POST https://findland.app/api/demo/reset` with `{"credits": 30}` or `{"credits": 0}`.
   - Owner page: https://findland.app/claim/door-demo-business (wallet, limits, CREEM test checkout, card 4111 1111 1111 1111).
   - Do not press reset twice at the same moment: two resets at once add the credits twice.
   - PHONE CALL (task call1, real since 3 December). Requests for this business go out as a real phone call:
     its owner page says "reach by: call". The phone that rings is always OWNER_TEST_PHONE (Patrick's mobile),
     the caller id is the account's Romanian number. The call says: "Hello, this is an AI assistant calling
     Koski Plumbing on behalf of a customer, through Findland. Can you take a leak repair for 2 people on
     Friday 4 December at 9 AM?" Say yes, no, or another time ("can you do eleven instead").
     Reset before a run:
     1. Open https://findland.app/demo-business/reset and press "Set wallet to 30 credits".
     2. Open https://voice.findland.app/health. It must say `"phone":true`, `"wallet":"real"`, `"store":"redis"`.
        If it does not load, start the voice service on the cloud machine, from the repo folder:
        `tmux new-window -d -t hack -n voice -c "$PWD" "$PWD/voice/run.sh"` (needs the TWILIO_* values,
        TWILIO_FROM_NUMBER, OWNER_TEST_PHONE and VOICE_PUBLIC_URL in `.env.local`).
     3. Have the phone in your hand. It rings for 25 seconds. Not answered: the booking ends refused with
        "could not reach the business by phone" and nothing is held.
     Run, from the cloud machine (works today): in the repo folder
     `USE_REAL_VOICE=1 node --env-file-if-exists=.env.local --import tsx voice/call-proof.ts yes`.
     The phone rings within 3 seconds. It prints the booking, the transcript and the wallet before and after.
     Run, from Claude or ChatGPT through the connector: works once `USE_REAL_VOICE=1` is set on Vercel and the app is
     deployed again (until then the router logs "call is not running" and uses the confirm page). Then ask
     for a booking at the demo business and the phone rings.
     Back to the confirm page: on https://findland.app/claim/door-demo-business pick "link" and save, or
     `node --env-file-if-exists=.env.local --import tsx voice/call-proof.ts reach link` (`reach call` turns
     the call back on).
     One phone call at a time, only for doors whose id starts with `door-demo`. Anything else gets the confirm page.
3. Koski Sauna Repair (Findland demo business). Ours, not a real company. Its only way in is a web form.
   - Door id: `door-demo-form`. Its form: https://findland.app/demo-business/contact (the page still says Koski Plumbing).
   - A booking request to it starts a browser on a boat cloud machine that types the request into the form and
     sends it once. Open https://findland.app/live first: the browser shows there while it works (about 18
     seconds), then the before and after screenshots stay for 90 seconds.
   - The owner answers with the link inside the form message (`/r/<booking id>`), same confirm page as always.
   - Found by `find_businesses` for "sauna repair" in Rovaniemi. Not in the results for "plumber".
   - Fee: 3 credits. Reset to 30 credits: https://findland.app/demo-business/reset, third block. Without a
     browser: `POST https://findland.app/api/demo/reset` with `{"credits": 30, "doorId": "door-demo-form"}`.
   - Only this form and the husky farm's form (4) can be filled. Any other door with the form switch on gets the confirm page.
4. Hankikoira Husky Farm. THE MAIN DEMO BUSINESS (task husky2). Ours, not a real company: the last line of
   its page says the Findland team runs it for demonstrations. A teammate plays the owner.
   - Door id: `door-demo-husky`. Business page and form: https://findland.app/hankikoira-husky-farm
   - Reached by PHONE CALL by default. The phone that rings is always OWNER_TEST_PHONE, never another number.
     The call is made by the team's voice bridge (https://call.findland.app, `VOICE_ENGINE=bridge` on Vercel).
     EVERY request to this farm rings that phone while it is on call. Do not test with it casually.
   - The switch: https://findland.app/demo-business/reset, first block, "Reached by: phone call (default) |
     its own web form". On "its own web form" a browser on a boat cloud machine types the request into the
     form on the farm's page and sends it once (`channel: "form"`, about 16 seconds, watch it on /live). The
     owner then answers with the link inside the form message (`/r/<booking id>`). What arrived through the
     form: https://findland.app/hankikoira-husky-farm/received (the last 20 requests).
   - The profile is built by the door builder: Keenable reads the farm's page live, like any other site. Offers,
     the 2 hour safari always first: husky safari 2 hours €95 per person, half-day safari €179 per person,
     kennel visit €35 per person. Open 8:00 to 18:00, up to 8 people.
   - Found first by `find_businesses` in Rovaniemi for "husky", "husky safari", "husky tour", "husky farm",
     "dog sledding" and "sled dogs", `canBook: true`. The real husky operators of the town follow it.
   - What the call carries: the offer in spoken words ("a two hour husky safari", "a half-day husky safari",
     "a one hour kennel visit"), the number of people, the day and time as a person says them ("Saturday 5
     December at 11 AM") and the guest's name. The booking keeps the same spoken offer name, so the chat, the
     form and the confirm page show it too.
   - Fee: 3 credits per confirmed booking. A reset sets 30 credits. "Set to 5 free bookings (15 credits)" is
     the amount a business gets when it claims.
   - How the guest pays: on arrival, card or cash. After the owner confirms, `get_booking` returns `pay`: for
     the two hour safari and 2 people the total is €190 (2 x €95, source: the farm's page), pay on arrival,
     free cancellation up to 24 hours before the start. No payment is taken on the form or by us.
   - RESET BEFORE EACH RUN: open https://findland.app/demo-business/reset and press "Set wallet to 30 credits"
     in the first block (Hankikoira Husky Farm). It reads the page again with Keenable, claims the door, puts
     it back on phone call, cancels its open bookings, empties the list of arrived requests and sets the wallet.
     Without a browser: `POST https://findland.app/api/demo/reset` with `{"credits": 30, "doorId": "door-demo-husky"}`.
     Add `"reach": "form"` to end on the web form instead.
   - Owner page: https://findland.app/claim/door-demo-husky

## How the guest pays (task husky1)

We never take the guest's money. The guest pays the business the way that business already takes payment.
- The owner sets it on the claim page with one field: their own payment link (bank, MobilePay, invoice), or
  "on arrival, card or cash". Empty means "the business will send payment details".
- A confirmed booking carries one pay block (`pay` in `get_booking`, and on `/r/<booking id>` and the receipt
  on `/earnings/<door id>`): what to pay, how to pay, and the cancellation sentence when the site states one.
  The total is price per person times people, only when that price is on the business's own site. No price
  on the site: no total.
- The husky farm: pay on arrival, card or cash. Kuura Aurora Tours: a demo payment link,
  https://findland.app/kuura-aurora-tours/pay, a page of ours that says "this is where the business's own
  payment page would open" and that Findland does not process guest payments. Press the aurora reset once to
  put the link on its door.

## Mocked right now

(Every step that is faked is listed here. Remove the line when it becomes real.)
- Outreach to real businesses: demo mode (`OUTREACH_MODE=demo`, the default). A request for a real business is
  answered by the Findland team on the confirm page (or OWNER_TEST_PHONE, or our demo form). No real business
  is phoned, emailed or sent a form. Every booking, log line, card and confirm page says "demo mode"
- Email as a way to send a request: not built. Email-only businesses answer "cannot be reached through Findland yet"
- The message "you have received 5 bookings through Findland; claim your profile and top up" is written to the
  log with the claim link. It is not sent to the owner
- Claiming still adds credits for 5 free bookings, also when the business already used some of its 5 before claiming
- /live headline (task tours1): in demo mode the big number counts every found business, because every request is a phone call to the team. The line under it gives the count by contacts really found (call, web form, own online link), email only, and none yet. Outside demo mode the big number is that smaller count
- Town data (task tours1): the map, the headline, /owners and /api/town-facts read the whole town (846 businesses in the files: OpenStreetMap, SELECT discovery, company register). `find_businesses` in the app still reads `data/towns/rovaniemi.json` (82 doors) plus the store, so an assistant does not find the new operators by search yet
- 222 businesses on the map have no phone, form or email on record (mostly OpenStreetMap places without a website). "How it takes bookings" is still not stated for about 290
- Real or fake per service is set by USE_REAL_* env values and shown at /api/health. Live at 13:40: Keenable, CREEM (test mode), the Claude answer reader and the shared store are real. The MCP tools and owner pages use them since 13:07 (task h1)
- Owner channel: one router picks link, call or form per door and logs why (task w1). Link is the confirm page
  on the owner's phone: no message leaves the app. Form is real for `door-demo-form` only (a boat browser fills
  our own demo form). Call falls back to the confirm page until the voice service is on
- Voice call: real (task call1). Real calls through Twilio reached OWNER_TEST_PHONE on 3 December, with the
  real store, the CREEM test wallet and the Claude reader. On findland.app the call is still off: the router
  uses it only when `USE_REAL_VOICE=1` is set on Vercel, and it is not set. The voice service speaks English
  only and calls only OWNER_TEST_PHONE, whatever number the business has
- Email to the owner (task em1): every request (call, form or link) is also emailed with the confirm link when RESEND_API_KEY and OWNER_TEST_EMAIL are set on Vercel, and only ever to OWNER_TEST_EMAIL, whatever address the business has. Off until both are set
- Earnings receipt: "page version" is the time the fact was read, until t1 stores the Time Machine copy
- Steady line on the card and in get_door (task tm2): compared once at 14:00 on 3 December for the 82 doors of the town file and stored in the repo. A door built later has no line
- Owner pages: a real business's door is claimed only with a 6 digit code for the phone or email on its own
  site (`src/claim/guard.ts`). The code is made but not sent yet, so no real business can be claimed today.
  Doors whose id starts with `door-demo` are claimed with one press, and tests may claim only those.
- Owner pages: while the wallet is fake, a pack button adds its credits without a payment and the fake wallet takes 1 credit per booking whatever the door's fee

- Husky farm (task husky1): its page, form and receiving page are ours. The form fill is real (a boat browser).
  Its profile is read from the page by Keenable on each reset. If Keenable cannot read the page at that
  moment, the reset writes the same texts the page shows, and the live log says which of the two happened
- How the guest pays (task husky1): we show the business's payment option and never process a payment. The
  aurora payment link leads to a page of ours, not to a real payment page. `mcp.findland.app` does not show
  the new `pay` fields on its cards yet (note: `tasks/NOTE-for-mcp-server-payment.md`)

## Checked end to end at 13:40 on 3 December (task h1)

On https://findland.app with real Keenable, the CREEM test wallet, the shared store and the Claude answer
reader. Door used: Putkimies Rovaniemi (a real plumber, built from its own site, claimed by the tester, and set
back to unclaimed at 14:05, see below). Three runs, 6 small breaks found and fixed on the way. Run 3 passed all 12 steps. Run 2 passed
too, apart from an unclear refusal reason (fixed before run 3). After run 3 one more break was fixed: the owner
page showed 64 credits with 65 in CREEM. So there are not yet two runs in a row with nothing to fix.
Seconds are from run 3. Screenshots: `docs/e2e/`.

| # | Step | Result | Seconds | What a judge sees |
|---|---|---|---|---|
| 1 | `/api/health` | pass | 0.2 | Keenable, CREEM, reader and store say "real". The owner channel says "fake" (it is the confirm page) |
| 2 | Town map `/live` | pass | 0.3 | "91 businesses in Rovaniemi can now be found by AI assistants", grey and green dots, a live log. `/town` does not exist (404) |
| 3 | Build a door (plumber, tour operator) | pass | 13 and 12 on a first search, 0.4 after | Services, area, hours, phone, each with a link to the page it came from. The logo box on the plumber card is blank and there is no trust line on the card |
| 4 | Claim, top up with the CREEM test card | pass | 30 | The CREEM test checkout, then back on the owner page with 30 more credits. The webhook line "CREEM: +30 credits" is in the live log within 1 second |
| 5 | MCP: find_businesses, get_door, request_booking, get_booking | pass | 0.4 each | The bookable plumber is first in the list. The request comes back "sent_to_owner" at once |
| 6 | Owner confirm page: confirm, decline, another time | pass | 11 for all three | "9:00" shows as 9:00. Each answer reaches get_booking within a second |
| 7 | Window ends, one credit leaves, charge again | pass | 20 (the window) | Wallet 67 to 66 in the app and as a 1 credit debit in CREEM. Asking again 4 times: still 66 |
| 8 | Cancel inside the window | pass | 0.5 | "cancelled", hold released, wallet stays at 67 |
| 9 | Request on a door with 0 credits | pass | 0.2 | "refused: wallet empty: the door is paused until the owner tops up", in red on the map screen |
| 10 | `/chat`: book by typing | pass | 5 to the request, 4 more after the owner confirms | Each tool call with its result, then "Putkimies Rovaniemi has confirmed your booking" with source links |
| 11 | Earnings and receipt | pass | 2 | "4 confirmed jobs", fee paid with the CREEM charge id, "facts from putkimiesrovaniemi.fi, page version read 13:08" |
| 12 | `mcp-server/`: `make check`, `make smoke` against the live app | pass | 2 and 1 | 85 tests pass. Smoke: 6 of 6 ok. In run 1 smoke failed: search took 20 s, its limit is 10 s |

Still open after the check:
- One booking in run 1 (d0908f85) was marked charged with a fake charge id and CREEM was not debited. Some
  process that shares the live store but runs the fake wallet settled it. It did not happen again in runs 2 and 3.
- Test data: cleaned at 14:05 (task clean1). `door-putkimiesrovaniemi-fi` is unclaimed again and information
  only, with its 20 facts kept. Its 15 test bookings, its log lines and its CREEM test wallet (65 credits) are
  gone. Also gone: the 4 refused E2E bookings, the test door `voice-test-a4` and `door-findland-app`.
  List what a later check left behind: `pnpm dlx tsx --env-file-if-exists=.env.local scripts/store-clean.ts`
  (a dry run, add `--apply` to remove).
- Every check from now on claims and books only `door-demo-business`. Never a real business.

## Backups

- Call does not connect: the confirm page on the owner's phone.
- The connector (https://mcp.findland.app/mcp) fails in Claude: add the same address in ChatGPT, or ask from the business page and answer on the owner page.
- Network fails: the 2-minute video.
