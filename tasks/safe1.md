owner: Patrick's agent safe1
status: done
folders: src/safe (new), src/app/api/mcp, src/outreach, src/services, src/owner-channel/form/allowed-forms.ts, src/app/demo-business/reset, DEMO.md, tasks/safe1.md, tasks/NOTE-for-mcp-server-safe1.md
on the demo path: the stage phone call (kept behind a switch), and every stranger's call to the connector

## What
Make the public connector safe for strangers. A request for a real business never starts a phone call, a form
fill or an email: request_booking answers with a booking plan (status handoff). Phone calls stay for the team's
demo businesses, only while "stage calls" is on at /demo-business/reset. Limits per caller on /api/mcp.

## BEFORE THE STAGE DEMO TONIGHT

Open https://findland.app/demo-business/reset and press "ON for 30 minutes" under "Stage calls". Without it
the husky farm answers "this demo business answers by phone during live demos only" and no phone rings.
It turns itself off 30 minutes after the first press. Pressing ON again while it is on adds no time.

## Result: what shipped (4 December)

Ship 1, dfddc24, points 1, 2 and 4:
- `request_booking` for a real business (any id not starting `door-demo`) answers at once with a plan,
  status `handoff`: how the business takes bookings with the sentence and its page, its own booking page,
  public phone and email with their source, the prices its site stated, and one next step. `get_booking`
  returns the same plan. Kept 14 days. Nothing in it says the business was contacted (`contacted: false`,
  the text starts "NOT BOOKED YET. Findland has not contacted <name>"). No email is asked from the traveller.
- `get_door` and `find_businesses` carry the same plan as `bookingPlan`, so a card can show the link at once.
  Real businesses now say `canBook: false` with the reason "Findland does not contact <name> for you...".
- The hard block `src/safe/gate.ts`, wired in `src/services/index.ts`: the call, the form fill and the email
  are refused for every real business in every mode, also `OUTREACH_MODE=live`, also from the owner claim page.
- "Stage calls" switch on /demo-business/reset: OFF by default, off by itself after 30 minutes, off when the
  store cannot be read. On: demo businesses work as before and the only number a call carries is OWNER_TEST_PHONE.
- Tool descriptions and the server instructions rewritten: no promise of a call, no "demo mode" wording.
  The sentence about check_availability reads "If this connector lists a tool called check_availability, call it..."
  so it was true before book1 shipped and is true now.

Ship 2, 24799c3, point 3 and the review fixes:
- Per caller (hash of IP and client name, the raw IP is never stored or logged): 30 tool calls a minute and
  10 request_booking a day, counted in Upstash under `findland:limit:*`. Plain answers when hit.
- Store down or slower than 1.5 seconds: reads go through, request_booking is refused with a plain sentence.
- Every text argument capped (300 characters, less for ids, names and towns). Times in the past refused for
  find_businesses, request_booking and check_availability.
- Our own public server sends everyone from one address: it gets a shared budget (600 a minute, 300 plans a
  day) until Ioan passes a caller id on. See the note for him.
- From the independent review: `/api/form/fill` no longer starts a browser for a request about a real
  business; ON does not extend a running stage switch; a fact with no kept page carries no made-up source
  and says so; the same idempotency key with other details gives a new plan; a store error on get_booking
  is a plain sentence.

Ship 3: the map and the live screen no longer say "every request is a phone call to the Findland team" for a
real business. DEMO.md has the stage switch as the first step. This file and the note for Ioan.

## Checks I ran, with output

1. `pnpm check` green on each ship (the ship command runs it).
2. All tests: `tsx --test` over every `src/**/*.test.ts`: `# pass 142, # fail 0` (107 before I started).
   New: `src/safe/safe.test.ts` (7) and `src/safe/limits.test.ts` (6). The three asked proofs:
   - "a public request for a real business: no channel is called, the answer is a plan with sources" (also with OUTREACH_MODE=live)
   - "a demo business with stage calls off: no call, a friendly answer"
   - "a demo business with stage calls on: the call goes to OWNER_TEST_PHONE only"
3. Live, https://findland.app/api/mcp, 4 December about 10:15 Finnish time:
   - `find_businesses` husky safari Rovaniemi: `door-demo-husky canBook false, "This is a demo business of the
     Findland team. It answers by phone during live demos only."`; four real operators, each `bookingPlan.status handoff`.
   - `request_booking` on `door-rovanieminorthernlightstours-com`: `status handoff`, booking page, phone with
     source and readAt, 5 prices with sources. `get_booking` with its id: the same plan (compared, equal).
   - `request_booking` on `door-demo-husky` with the switch off: `status refused`, "Hankikoira Husky Farm is a
     demo business of the Findland team, not a real company. It answers by phone during live demos only, so
     nothing was sent." No call was started.
   - Past time: `The time in "when" (2026-12-01T11:00) is in the past. It is now 2026-12-04T10:16 in Finland.`
   - Long text: `The text in "doorId" is too long: at most 120 characters.`
   - 34 reads in 7 seconds: 30 ok, 4 limited, the first limited was call 31: `Too many requests: this connector
     takes 30 tool calls a minute from one user. Wait a minute, then call again.`
   - https://findland.app/demo-business/reset shows "Stage calls: OFF. No request can ring any phone."
   - https://mcp.findland.app/mcp `find_businesses` still answers (5 businesses).

## Not done, and not checked

- I did not switch stage calls ON on the live site, so the real call path with the switch on is proven by the
  test only, not by a ringing phone. Please try it once before the pitch.
- The 10 a day limit and the store-down rule are proven by tests, not live.
- Through mcp.findland.app a guest does not see the plan yet: Ioan's server stops at `canBook: false` and says
  "FindLand can't reach this business yet. Contact them yourself for now." True and safe, but not the plan.
  The three small changes are in `tasks/NOTE-for-mcp-server-safe1.md`.
- The booking link is only as good as the data: for about 13 of 131 checked operators we have their booking
  page, for the rest the plan gives the page where booking was read, or phone, email or website, and says so.
  engine1's exact booking address (`bookingEngine`) is not yet used inside the plan.

## My mistakes, so you know

- One live test sent a 400 character nonsense search before the cap was deployed. It started a live Keenable
  build (a few credits) and saved four junk profiles in the store: `door-trust-datadoghq-com`,
  `door-filer-medicinraadet-dk`, `door-codeforces-com`, `door-github-com`. They show only for nonsense
  searches. I did not delete them: say the word and I will.
- I changed assertions in five older tests that stated the rule you retired today (a real business can be
  asked and the team phone rings): `src/outreach/demo-all-calls.test.ts`, `src/find/fast-find.test.ts`,
  `src/demo-husky/husky.test.ts`. Each changed line has a comment "safe1, 4 December".

## The lead must decide

1. /demo-business/reset has no lock. Anyone who finds the address can press "ON for 30 minutes" and then make
   OWNER_TEST_PHONE ring through the connector, 30 minutes at a time. A code on the page needs one Vercel
   variable (for example `STAGE_CODE`). Say yes and I add it, working without the variable as today.
2. The voice services (`voice/`, `voice-live/`, `voice-bridge/`, not mine) do not read the stage switch. Their
   own `POST /calls` rings the test phone for any open booking of a demo business. Someone who knows the
   voice address and a booking id can use that with the switch off. Fix belongs to the owner of those folders.
3. A nonsense search still starts a paid live Keenable build when the town file has under 3 matches. The
   limits slow this down, they do not stop it. Worth a rule in src/find (not my folder).
4. Vercel variables: none needed. Nothing new to set. `DEMO_ALL_CALLS` no longer matters for the connector.
5. 14 days for keeping a plan (with the guest's first name in it): fine, or shorter?
