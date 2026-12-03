owner: Patrick's agent (agent-stage2)
status: done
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
Done on findland.app, five ships (4ff2d42, e3d47f4, ebe526a, ee59e2d, 3c36418).
1. `door-demo-aurora`, "Kuura Aurora Tours", page https://findland.app/kuura-aurora-tours, 4 offers with prices, 7:00 to 24:00, reach by call, claimed, 30 credits, fee 3, first block on /demo-business/reset. Live `find_businesses` "northern lights" in Rovaniemi at 21:00 for 2: first, `canBook: true`. The plumber no longer offers an aurora tour and is not in that result.
2. `Booking.channel` is written when the request is sent. Live: `request_booking`, `get_booking` and `cancel_booking` on the aurora door all returned `channel: "link"`.
3. A repeated key reuses only an open booking. Live: same key while open gave the same booking, after a cancel it gave a new one. 11 flow tests pass (`pnpm dlx tsx --test src/flow/booking-flow.test.ts`).
4. One fee sentence (`FEE_TEXT` in `src/pricing/fee.ts`) on the claim page, the earnings page, /owners, README and DEMO.md. The 1, 3, 6 levels stay.
5. DEMO.md has the BOOKING_WINDOW_SECONDS note.
Not done, for a human: `USE_REAL_VOICE=1` is not set on Vercel, so on findland.app the aurora door's request goes to the confirm page and says `channel: "link"`, no phone rings. The voice service on the cloud machine needs one restart on the new code, or it drops `channel` when it writes the answer. The pages / and /pricing (home folder) still say a flat "€3 per confirmed booking". The aurora page shows no phone number, on purpose: we own no number to print.
