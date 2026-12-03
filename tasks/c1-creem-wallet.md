owner: Patrick's agent (c1)
status: done
folders: src/creem, src/app/api/creem
on the demo path: steps 3 and 4

## What
The real WalletService on CREEM test mode. A credit pack product created from code (10 booking credits).
`topUpLink(doorId)` creates a checkout and returns its address. A webhook route checks the signature and
handles a repeated delivery safely. `balance(doorId)` reads the credits from CREEM. `hold`, `charge(bookingId)`
and `release`: the charge takes one credit in CREEM with the booking id as the repeat-safe key; holds are
kept on our side. An empty wallet makes the door "paused".
KEYS: build ONLY against a test key (it starts with `creem_test_`, server `https://test-api.creem.io`). The
key named `CREEM_LIVE_API_KEY` is the real store: never use it in code or in a test. `CREEM_TEST_API_KEY` in
`.env.local` is a working test store. Better: switch the CREEM dashboard to test mode, make a test key there
and use that one, so the team can see the test payments in the dashboard.
Full docs offline: `~/hack-kit/docs/creem/` (`llms-full.txt`, `openapi.json`, `SKILL.md`, 43 pages).
Tested calls, the test card and one doc mistake to avoid: `~/hack-kit/notes/creem.md`. During development
use `creem listen` to receive webhooks. Money amounts are whole cents, never decimals.
Ask at the 10:30 workshop: is a fixed fee per confirmed booking from a prepaid wallet fine, and is there a
built-in hold?

## Proof it works
On the live address in test mode: pay a top-up with the test card, the balance goes up by 10; charge one
booking, it goes down by 1; charge the same booking again, it does not move; send the same webhook twice,
credits are granted once.

## Result
Shipped `CreemWallet` in `src/creem` (CREEM test mode, 10-credit pack for €10, hold on our side, charge keyed by booking id) plus `/api/creem/top-up`, `/api/creem/wallet`, `/api/creem/webhook`; proven on findland.app with door `c1-proof-plumber` (test card top-up 0→10, charge 10→9, same charge again stays 9) and a real signed CREEM event replayed twice in `src/creem/proof.ts` (granted once, tampered body 401); still open: set `CREEM_WEBHOOK_SECRET` on Vercel and register the webhook to `https://findland.app/api/creem/webhook` (my agent has no Vercel access), and a5 must swap `FakeWallet` for `creemWallet` from `src/creem/instance.ts`.
Webhook registered by API on CREEM test mode: `wh_test_5iAYsJD3oaxig7ESA9RjIH` to `https://findland.app/api/creem/webhook` for `credits.granted` and `credits.consumed`; its secret is in `.env.local` as `CREEM_WEBHOOK_SECRET` (local check: right signature 200, wrong or missing signature 401). A human must copy `CREEM_WEBHOOK_SECRET` to Vercel and set `USE_REAL_CREEM=1` there.
