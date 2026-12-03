owner: Patrick's agent (agent-stage2)
status: doing
folders: src/app/aurora-tours, src/app/demo-business, src/app/api/demo, src/keenable/monitor, src/app/api/mcp/tools.ts, src/flow, src/contracts (additive), src/fakes/fake-store.ts, src/store/redis-store.ts, src/app/(owner), src/app/owners, src/doors/find-and-rank.ts, README.md, DEMO.md, tasks
on the demo path: step 2 (the business found on stage must read as a real tour company, and a card must keep saying how the request went)

## What
Round 2 of the stage fixes from a teammate's review, each shipped alone:
1. A second demo door for the northern lights tour: its own name, its own page on findland.app, offers with
   prices, hours 7:00 to 24:00, reached by call (only OWNER_TEST_PHONE rings), claimed, with credits,
   resettable from the reset page, first for "northern lights" in Rovaniemi with `canBook: true`.
   The plumber stays as the second demo business.
2. `get_booking` and `cancel_booking` carry `channel`, stored on the booking at request time. "call" only when
   a call was really placed.
3. `request()` reuses a booking for a seen key only while that booking is open. Tests.
4. One fee sentence everywhere (claim page, owner pages, README, DEMO.md). The three levels stay.
5. DEMO.md: BOOKING_WINDOW_SECONDS is 30 on Vercel production for the event, 300 afterwards.

## Proof it works
On the live address: `find_businesses` "northern lights" in Rovaniemi returns the new door first with
`canBook: true`; `get_booking` after a request carries `channel`; the flow tests pass; the fee sentence reads
the same on every page.

## Result
(filled when done)
