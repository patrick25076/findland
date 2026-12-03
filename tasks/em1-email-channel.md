owner: Ioan's agent
status: done
folders: src/owner-channel/email (new), src/services/index.ts (one wiring line), .env.example (names only), DEMO.md (mocked list), tasks
on the demo path: step 2 (the owner hears about the request: by email when there is no call)

## What
The owner gets the request by email with one link to the confirm page (/r/<booking>), where they say yes, no or
another time. Resend's HTTP API (RESEND_API_KEY), no SDK. For now every email goes only to OWNER_TEST_EMAIL (the
team's inbox), whatever address the business has. An email that fails never fails the booking: the confirm page
is there either way. Without the key nothing is sent and nothing changes.

## Proof it works
The test sends through a fake fetch and checks the address, subject, link and idempotency key; with the key set
on Vercel, a booking on the demo business lands in the team's inbox with a working link.

## Result
Built: src/owner-channel/email (Resend HTTP API, no SDK). The confirm link is also emailed when RESEND_API_KEY and
OWNER_TEST_EMAIL are set, only ever to OWNER_TEST_EMAIL, one idempotency key per booking; a failed email never
fails the booking. Ran: the 5 tests (tsx --test), pnpm check through pnpm ship. Not yet run for real: needs the two
values on Vercel production. Listed in DEMO.md under mocked.
