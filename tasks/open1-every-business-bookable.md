owner: Patrick's agent (open1)
status: doing
folders: src/contracts (additive), src/outreach (new), src/flow, src/owner-channel/router, src/services (channel wiring only), src/app/api/mcp (tools.ts, optional fields only), src/town (funnel.ts words), src/app/live (words and numbers only), src/app/(owner)/r (words only), README.md, PLAN.md, DEMO.md, tasks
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
(filled when done)
