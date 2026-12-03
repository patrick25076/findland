owner: Patrick's agent (open1)
status: done
folders: src/contracts (additive), src/outreach (new), src/flow, src/owner-channel/router, src/owner-channel/form (demo-mode redirect only), src/find (test only), src/app/api/mcp (tools.ts, optional fields only), src/town (funnel.ts words), src/app/live (words and numbers only), src/app/(owner)/r (words only), README.md, PLAN.md, DEMO.md, tasks
on the demo path: step 2. A real business from the map can be asked, answered in demo mode by the team.

## What
Product decision by the project owner: every business we can reach is bookable from day one, claimed or not.
Each business has 5 free confirmed bookings. After the fifth, requests are held and the owner is told to
claim and top up. Businesses with their own online booking still get their link handed over, no charge.
SAFETY SWITCH: OUTREACH_MODE=demo is the default. In demo mode no real business is phoned, emailed or sent
a form: the call goes to OWNER_TEST_PHONE, the form is our own demo form, and the booking, the log and the
card say so.

## Proof it works
Tests: the counter, the fifth and sixth booking, the safety switch (no code path reaches a real number or
form in demo mode). On findland.app: a request to a real tour operator from the map goes to the team's
confirm page with the demo label, and its free bookings go from 5 to 4.

## Result
Shipped in 3 pieces (780437b, 402b9c7, db96ead). Ran: the tests, `pnpm check` on every ship, and the flow on findland.app.
- Contracts (additive): `Door.freeBookingsLeft`, `Booking.paidBy`, `Booking.demoMode`, `Booking.demoNote`.
- `src/outreach/`: the mode switch, the redirected target, the free counter, reach and the card words.
- Router: an unclaimed business goes by call (phone found) or form (form found). Its own online booking: link
  handed over, nothing sent. Email: "not built yet" in the reason, call or form used when there is one.
- Flow: a confirm uses one free booking (5 to 4), a cancel in the window gives it back, the window end takes no
  fee. After the fifth, the request is refused with "held: ..." and the owner message with the claim link is
  logged. A claimed business pays credits as before. No wallet call for an unclaimed business.
- MCP tools: same names and fields. New optional fields: `reachableBy`, `freeBookingsLeft`, `freeBookingsAtStart`,
  `demoMode`, `demoNote`, `paidBy`. Among bookable results a claimed business is listed first.
- Tests: 21 in `src/outreach/outreach.test.ts` (counter, fifth and sixth booking, safety switch over 120 shapes
  of real business with spy channels and with the real voice and form channels on a stubbed network), 66 pass
  in all. An independent review found no path to a real number or form.
- Live proof, 15:11: `request_booking` for Polarised Tours (real, from the map) came back `sent_to_owner` with
  the demo note. The confirm page showed the demo label, Confirm was pressed, `freeBookingsLeft` went 5 to 4,
  the booking ended with `paidBy: free`. Screenshots: `docs/e2e/open1-confirm-demo-mode.png`, `open1-live-card-demo-mode.png`.

Still open, not built here:
- The headline (task tours1, `src/town/funnel.ts`) counts 23 email-only businesses as bookable. The tools say
  they cannot be reached yet. 273 dots are green, the headline says 277.
- The tonight strip on /live (`src/tonight`) still counts only claimed businesses ("0 take bookings from assistants").
- Claiming still grants credits for 5 free bookings whatever was used before the claim (`src/app/(owner)/claim`).
- Two confirms at the same moment with one free booking left can both pass (read then write, no lock).
- The voice service on the cloud machine runs older code: restart it before `USE_REAL_VOICE=1`, or a call's
  answer for an unclaimed business tries the CREEM wallet instead of the free counter.
- Task em1 (email channel) must send through `outreachTarget` so demo mode holds for email too.
