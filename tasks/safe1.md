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

## Follow ups from the lead (4 December, later)

### 1. The four junk profiles are deleted

Only these four ids, with `src/safe/delete-junk.ts` (it reads the store address from the environment, shows
first, deletes only with `--delete`, and keeps anything that is not unclaimed). Each was unclaimed with 0 bookings.

```
door-trust-datadoghq-com: "Datadog", unclaimed, in list 1, bookings 0
  deleted profile 1, removed from list 1
door-filer-medicinraadet-dk: "Medicinrådet", unclaimed, in list 1, bookings 0
  deleted profile 1, removed from list 1
door-codeforces-com: "C. Target Practice", unclaimed, in list 1, bookings 0
  deleted profile 1, removed from list 1
door-github-com: "pyphysim", unclaimed, in list 1, bookings 0
  deleted profile 1, removed from list 1
```

Read again from the store afterwards: all four `no profile, in list 0, bookings 0`. On the live connector
`get_door` answers `No door with id <id>. Use find_businesses first.` for each of the four.

### 2. The plan uses engine1's booking address first, and points to check_availability (ships 16a7aef, da5d5a1)

- `bookingLink` now comes first from `data/towns/rovaniemi.engines.json` (`bookUrl`, with `bookingEngine`, the
  page it was seen on and the time). 299 of the 459 operators have such an address. The older evidence file
  and the page where booking was read stay as the fallback.
- When a booking system was seen, the plan says "takes bookings on its own website, through <system>" and
  keeps the older sentence (for example "by email") under `howTheyBook.alsoStated`.
- New fields: `bookingEngine` and `liveCheck`. `liveCheck` is true when book1's check_availability can read
  the operator's calendar (5 Bokun operators today). Then `nextStep` starts "Call check_availability with
  businessId ..., date ..., people ... and offer ...", and the direct link is the fallback in the same sentence.
- Tests: `src/safe/engine-plan.test.ts` (3). All tests: `# pass 145, # fail 0`.

Live on https://findland.app/api/mcp, three real operators with three different systems, `request_booking`
for 2 people on 6 December, then `get_booking`:

```
deploy seen after 30 s
== door-babahusky-com | Baba Husky | status handoff | contacted False | bookingEngine FareHarbor | liveCheck False
   bookingLink {"url": "https://fareharbor.com/embeds/book/babahusky/?full-items=yes", "what": "where a guest books on their own site (FareHarbor)", "bookingEngine": "FareHarbor", "source": "https://babahusky.com/", "readAt": "2026-12-04T08:14:31.331Z"}
   summary Baba Husky takes bookings on its own website, through FareHarbor. Findland does not contact it: the traveller books directly.
   howTheyBook {"method": "online", "evidence": "ype-custom menu-item-object-custom menu-item-2726\"><a href=\"https://fareharbor.com/embeds/book/babahusky/?full-items=yes\">Tours</a></li> <li id=\"menu-item-1656\" class=\"menu-item me", "source": "https://babahusky.com/", "readAt": "2026-12-04T08:14:31.331Z", "al
   nextStep Open https://fareharbor.com/embeds/book/babahusky/?full-items=yes and book "Husky safari" for 2 on 2026-12-06 there. Nothing is reserved until the traveller finishes it with the business.
   price False []
   get_booking same plan: True
== door-reindeerfarmrovaniemi-fi | Reindeer Farm Porohaka | status handoff | contacted False | bookingEngine Johku | liveCheck False
   bookingLink {"url": "https://porohaka.johku.com/en_US", "what": "where a guest books on their own site (Johku)", "bookingEngine": "Johku", "source": "https://www.reindeerfarmrovaniemi.fi/", "readAt": "2026-12-04T08:17:16.086Z"}
   summary Reindeer Farm Porohaka takes bookings on its own website, through Johku. Findland does not contact it: the traveller books directly.
   howTheyBook {"method": "online", "evidence": "Check and book online.", "source": "https://www.reindeerfarmrovaniemi.fi/", "readAt": "2026-12-03T09:33:07.761Z"}
   nextStep Open https://porohaka.johku.com/en_US and book "Reindeer sleigh ride" for 2 on 2026-12-06 there. Nothing is reserved until the traveller finishes it with the business.
   price False []
   get_booking same plan: True
== door-beyondarctic-com | Beyond Arctic | status handoff | contacted False | bookingEngine Bokun | liveCheck True
   bookingLink {"url": "https://widgets.bokun.io/online-sales/05c75c5d-031d-4c35-9577-3fc9b5360573/experience-calendar/36152", "what": "where a guest books on their own site (Bokun)", "bookingEngine": "Bokun", "source": "https://beyondarctic.com/", "readAt": "2026-12-04T08:05:25.415Z"}
   summary Beyond Arctic takes bookings on its own website, through Bokun. Findland does not contact it: the traveller books directly.
   howTheyBook {"method": "online", "evidence": "</div> </div> <button data-bokun-url=\"https://widgets.bokun.io/online-sales/05c75c5d-031d-4c35-9577-3fc9b5360573/experience-calendar/36152\" class=\"ba-btn ba-btn--mint js-ba-book\" type=\"button\"><span", "source": "https://beyondarctic.com/", "readAt": "2026-12-0
   nextStep Call check_availability with businessId "door-beyondarctic-com", date "2026-12-06", people 2 and offer "Husky safari": it reads their calendar now and returns bookingUrl, the page to book on. Give the traveller that page. If the check cannot be read, open https://widgets.bokun.io/online-sales/05c75c5d-031d-4c35-9577-3fc9b5360573/experience-calendar/36152 and book "Husky safari" for 2 on 2026-12-06 there. Nothing is reserved until the traveller finishes it with the business.
   price False []
   get_booking same plan: True
```

What this output also shows, so nobody is surprised:
- `price False` on all three: our profiles hold no price for these operators, and the plan says so instead of guessing.
- For FareHarbor and Bokun the `howTheyBook.evidence` is the piece of page source engine1 kept (HTML), not a
  sentence. It is true and sourced, but a card should show `summary`, not `evidence`.
- Nothing was opened or submitted on any operator's site for this check: the plan is built from stored data.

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
  searches. Deleted later the same day on the lead's word, see "Follow ups".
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
