owner: Patrick's agent (husky2)
status: done
folders: src/demo-husky, src/app/demo-business/reset, src/app/api/demo, src/keenable/monitor/demo-reset.ts, src/find, src/app/api/mcp (ranking and optional fields only), src/owner-channel (router rule, call request fields), src/outreach (the demo rule), src/flow (the demo rule), src/payment (offer matching), src/app/live (focus default), src/app/hankikoira-husky-farm (one sentence), DEMO.md, PLAN.md, tasks
on the demo path: step 2 (the husky booking by phone call, the stage demo)

## What
The stage demo is a husky safari booked through the connector. Hankikoira Husky Farm becomes the main demo
business, reached by call by default, with one switch on the reset page to show its web form instead. It is
first for six husky searches, the call carries a clean spoken request, and every example on our side is the
husky booking. Added at 16:10 by the project owner: in demo mode every booking request, for any business,
is a phone call to the team's test phone.

## Proof it works
On https://findland.app: the six searches return the farm first, a request with the farm switched to form
fills its form and confirms, and one real call at the end rings the test phone.

## Result
Done on https://findland.app. Ships: 7e664a3, a docs ship, 6432133, ffae3c8, bd153b7 and this file.

What a presenter presses
- Before a run: https://findland.app/demo-business/reset, first block (Hankikoira Husky Farm), "Set wallet
  to 30 credits". It puts the farm back on phone call, claimed, pay on arrival, 3 credits per booking.
- "Reached by: phone call (default) | its own web form" in the same block flips the same farm between the
  two ways. Without a browser: `POST /api/demo/reset` with `{"credits":30,"doorId":"door-demo-husky"}`, and
  `"reach":"form"` to end on the form.
- Kuura Aurora Tours needs no press. It was on call the whole time (`requestsReachBy: "call"`). Its
  `reachableBy` listed only what its page shows, an email and no phone number, so it read `["email"]`.
  `reachableBy` now names the way a request really goes first: `["call", "email"]`.

1. The farm, by call by default
- `src/demo-husky/farm.ts`: `withHuskyReach(door, "call" | "form")`. Every reset writes "call".
- Reset page: the farm is the first block, with the one switch. 30 credits is the main button, "5 free
  bookings (15 credits)" stays next to it.

2. Search, on the live address at 16:00
- https://findland.app/api/mcp `find_businesses` in Rovaniemi, all six: Hankikoira Husky Farm first,
  `canBook: true`, first offer "Husky safari, 2 hours", then Baba Husky and Huskypoint.
  husky, husky safari, husky tour, husky farm, dog sledding, sled dogs: 6 of 6.
- https://mcp.findland.app/mcp, same tool, not edited: 6 of 6 first. For "dog sledding" and "sled dogs" the
  connector ranks by its own word match and had the farm fifth. The app now sends an optional `kind` on the
  farm ("husky farm: husky safaris, dog sledding with sled dogs"), which the connector already reads.
- A claimed demo business leads only a search it offers (more than half of the search words in its name or
  offers). "reindeer farm": Reindeer Journey first, the farm not in the first three. "northern lights
  tour": Kuura Aurora Tours first, then Polarised Tours. "plumber": Koski Plumbing first.

3. What the call carries
- The booking stores the farm's offer the way a person says it: "a two hour husky safari", "a half-day
  husky safari", "a one hour kennel visit" (`src/demo-husky/spoken.ts`). A plain "husky safari" is the two
  hour one. The bridge reads `what`, `partySize`, `whenSpoken` ("Saturday 5 December at 11 AM") and
  `guestName` from the booking, so the guest name was already passed. No guest name note was needed.
- The POST /calls body now also carries those facts ready to speak, under `call`.
- The total still works with the spoken names: 2 people, two hour safari, €190.
- Found on the way: Keenable returned the farm's prices without the euro sign ("95 per person"), so no total
  was worked out. The farm's prices now keep the page's own text.

4. Husky as the default story
- /live shows the farm when nothing has happened yet. /chat was removed by a teammate during this task (its
  example was already the husky safari). DEMO.md: the 90 seconds are the husky booking, beat by beat, with
  the plumber as the second example. PLAN.md: the first paragraph, the scope line and the demo beat.
- `mcp-server/` still leads with a plumber in two descriptions: `tasks/NOTE-for-mcp-server-husky-demo.md`.

5. Proof
- FORM run (no phone rang): reset with `reach: form`, `request_booking` returned `sentBy: form` in 1 s, the
  boat browser filled and sent the farm's form in 15.3 s, https://findland.app/hankikoira-husky-farm/received
  showed name Anna Test, tour "a two hour husky safari", date 2026-12-05, time 11:00, 2 people. Confirmed on
  `/r/<id>`, `get_booking`: `in_window`, `channel: form`, pay on arrival. Picture: `docs/husky/husky2-form-confirmed.png`.
- THE ONE REAL CALL, 16:00:30, through https://mcp.findland.app/mcp `request_booking` (booking bc576579):
  "Called Hankikoira Husky Farm with the request", `channel: call`. The test phone rang at 16:00:35 and was
  answered. The assistant asked to book, said "a two hour husky safari", then "Saturday, December 5th, at 11
  AM". The owner offered 12:00. The call ended after 53 s and the booking is `counter_offer` with 12:00.
  So the call, the spoken offer name and the answer on the booking work. A plain yes and the fee leaving the
  wallet were not seen in this call (the owner offered another time), the fee was seen only in the unit tests.
- Unit tests: 105 pass in 11 files, 12 new in `src/demo-husky/husky.test.ts` and 9 new in
  `src/outreach/demo-all-calls.test.ts`. `pnpm check` green on every ship.

6. Every request in demo mode is a call (project owner, 16:10)
- One rule where the channel is chosen: `chooseChannel` in `src/owner-channel/router/choose-channel.ts`,
  behind `demoAllCalls()` in `src/outreach/mode.ts`. `DEMO_ALL_CALLS` is on by default in demo mode ("off"
  turns it off) and is always false when `OUTREACH_MODE=live`.
- For every real business in demo mode: `canBook: true`, the way is call, its status and limits do not
  refuse, the free bookings counter never holds or refuses (it still counts down to 0 for the card), nothing
  is charged. The result says `sentBy: "call"`, `demoMode`, and carries the demo sentence first in the text
  (`notice`) and in `reason` (the field the connector passes on).
- The redirect to OWNER_TEST_PHONE is unchanged. Test: for nine shapes of business (phone, form, email only,
  online booking, nothing found, free bookings used, claimed, paused, off) the call channel is handed the
  team's phone and no real phone, email or site.
- Exceptions: our own demo businesses keep their way in, so the farm on "its own web form" goes by form and
  an emptied wallet still refuses.
- Three older test files describe the rules this replaces in demo mode (free bookings, form, email refusal,
  claimed limits): `src/outreach/outreach.test.ts`, `src/flow/booking-flow.test.ts`,
  `src/find/fast-find.test.ts`. They now set `DEMO_ALL_CALLS=off` at the top and are otherwise unchanged:
  they test live mode and the switch-off rules. Their owners should know.
- Live check at 16:25, searches only, no request sent: `find_businesses` on https://findland.app/api/mcp shows
  `canBook: true` and `requestsReachBy: "call"` for Arctic Restaurant and Rafot (own online booking system,
  their booking link still shown), for Suma Sauna (only an email found) and for Nro1 Tour (web form).
  `door-demo-form` still says form.
- The voice bridge refused calls for door ids outside `door-demo`. bridge2 lifted that for demo mode at 16:20
  (c97231d, bridge restarted): any business's open booking now rings OWNER_TEST_PHONE, live mode unchanged.
- NOT TESTED with a real request on a real business: each one rings the phone, and the one ring of this task
  was already made. The first person who presses "Ask the owner" on a real business is the first real test.
  If the call does not start, the request falls back to the confirm page and the booking says `channel: link`.

7. Speed, request arriving to Twilio call created
- Before, measured on the one real call: 2.6 s. The app 0.4 s (request 16:00:32.7, POST /calls about 33.1),
  the bridge 2.2 s (1.33 s starting node to read the booking, 0.73 s creating the Twilio call).
- Removed on our side: the business is read while the booking is written, the "request reaches" log line
  and the demo label are no longer waited for before the call starts. About 0.15 s less by the count of
  store round trips. NOT MEASURED after: measuring needs a second ring.
- The big wait was the bridge's 1.33 s. The app now sends the facts in the POST body (`call`), and since
  16:20 the bridge uses them after one 0.2 s check that the stored booking says the same (bridge2 measured
  194 to 240 ms). Expected now: about 1.4 s from request to Twilio call, down from 2.6 s. Counted from the
  parts, not measured on a real ring.

Demo mode for a stranger on the public connector
- Read in the connector's code, not tested with a request on a real business (rule: test bookings only on
  door-demo). `booking_view` in `mcp-server/` passes on none of `demoMode`, `demoNote`, `notice`. For an
  unclaimed business it even says "<business> said yes". So today a stranger does NOT read clearly that the
  team answered.
- Done on our side: the sentence leads the text result of /api/mcp, and `reason` on the booking holds
  "Demo mode, not a real booking: the Findland team answered, not <name>. Nothing was sent to <name>.
  Contact them directly to book." The connector passes `reason` on in its data, not in its sentence.
- Needs the mcp-server owner: start `say` with it. Written in `tasks/NOTE-for-mcp-server-husky-demo.md`.

Ran: 1 check, 2 real runs on the live address (form run, one call), 3 shipped and live, 4 this file and DEMO.md.
Mocked: nothing new. The farm is ours and a teammate answers its phone, as DEMO.md says.
