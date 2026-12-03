owner: Patrick's agent (p1)
status: done
folders: src/pricing, src/creem, and the claim page's wallet box
on the demo path: step 3 (the fee) and the claim page

## What
The fee per confirmed booking depends on what a booking is worth to that business. It is a fixed number of
credits per business, set when the owner claims, shown before they pay. It is never a percentage of a single
booking, and the guest's money never passes through us.
- 1 credit = 1 euro. Three levels:
  - small (typical booking under 40 euro: a sauna slot, a haircut): 1 credit per confirmed booking
  - standard (40 to 150 euro: a guided tour, a call-out): 3 credits
  - large (over 150 euro: a multi-day trip, a big job): 6 credits
- `feeFor(door)` picks the level from the median price of the offers Keenable found on the business's own
  pages. No prices on the page (plumbers): use a default per kind of business (trades: standard). The owner
  sees the level, the reason ("your offers are mostly around 120 euro, source: <page>") and can ask for a
  lower level; never auto-raise after the claim.
- Top-ups through CREEM: three packs created from code: 30, 75 and 150 credits for 30, 75 and 150 euro. The
  first 5 confirmed bookings are free (5 x the door's fee is granted at claim).
- The charge after the cancel window takes `door.creditsPerBooking` credits in one repeat-safe call keyed by
  the booking id. Hold the same number at confirm. Refuse a request when the wallet cannot cover one booking.
- The claim page and the owner's earnings screen show: "You pay N euro per confirmed booking. Nothing for
  requests, questions or declined bookings."
Keep the existing 10-credit pack working until the new packs are proven, then remove it.
Background and price anchors: `~/hack-kit/notes/monetization-models.md`.

## Proof it works
Tests: three doors (sauna, tour, expedition) get 1, 3 and 6; a plumber with no prices gets 3. On the live
address in CREEM test mode: buy the 30 pack with the test card (wallet shows 30), confirm a booking on a
standard door (after the window: 27), charge the same booking again (still 27), and a door with 2 credits
and a fee of 3 refuses the next request.

## Result
Shipped: `feeFor(door)` in `src/pricing` (1, 3 or 6 credits from the median offer price, trades default 3; tests: sauna 1, tour 3, expedition 6, plumber 3), three CREEM packs (30, 75, 150) made from code, 5 free bookings granted once at claim, hold, charge and refusal by `door.creditsPerBooking`, the fee line on the claim and earnings pages, a "lower my level" link; old 10 pack removed. Proven on findland.app in CREEM test mode with `p1-proof-*` doors (removed after): fee 3 shown before claim and 15 free credits after, test card bought the 30 pack (wallet 30), confirmed booking after the window 27 (charge `cct_15gNMGd78IPO3MwAPTvP4T`), same booking charged again 27, a door at 2 credits with fee 3 refused the next request. Still open, not my folders: (1) the flow, `/live` and `/r` texts still say "1 credit" for every fee, and the flow's request check is `credits - held <= 0`, so the refusal at 2 credits comes from the wallet pausing the door ("door is paused"), (2) the fake wallet still takes 1 credit per booking, (3) a local dev server that shares the live store but runs the fake wallet settles live bookings without a CREEM charge (my first proof booking got `fake-charge-...` from the cu1 dev server): run local servers with `BOOKING_WINDOW_SECONDS` far above live or without the shared store.
