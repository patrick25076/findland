owner: Patrick's agent (pay1)
status: done
folders: src/pay, src/creem, src/app/pass, src/app/sales, src/app/owners, src/app/api/creem, src/app/api/pay, one small block in src/app/api/mcp/tools.ts
on the demo path: train challenge (10 of 30 points for real sales through CREEM)

## What
Real sales through CREEM today: a live mode switch that is off by default, the Findland Pass (5 euros) for
travellers, a confirmed listing (19 euros) for Rovaniemi businesses, and a /sales page for the jury.
Everything is one payment. No subscription. No paid ranking and no "featured" tag (lead's decision, 4 December).

## STEP 1. What CREEM needs before the store can take a real card payment

Read on 4 December 2026: creem.io/arctic-express-26, docs.creem.io (account-reviews, payout-accounts,
test-mode, webhooks) and ~/hack-kit/notes/creem.md.

### The short answer
There are two roads. Only the first one works today.

1. **Sponsor road (minutes).** The sponsor page says: "Live payments turn on as soon as you redeem your code."
   Team code on that page: `ARCTICEXPRESS26`. Limit: "Before verification, your team can accept up to $2,000
   in total live payments. Verification is required for payouts." So we can SELL today without the review.
   We can only be PAID OUT after verification, which can wait until after the pitch.
2. **Normal road (days, too slow).** Business details, identity check, payout account, then a review by the
   CREEM team: "typically completed within 1-2 working days", up to 3. Today is Friday. This road cannot
   finish before 19:00.

One open risk: the docs never mention the sponsor code, and the docs say every store needs a review first.
The sponsor page is the only source for "live at once". Step 4 below tests it with one real payment. If it
does not work, ask the CREEM people on the train straight away. That is the only fallback.

### What the owner does, in order

| # | Where | What | Time |
| - | - | - | - |
| 1 | creem.io, sign in | Create the account and the team store (store name: Findland). The sponsor page says a store name and a product page are enough, no separate website needed. Use a NEW store made in the dashboard. Do not use the old sandbox store from the hack kit: it is test only. | 3 min |
| 2 | Dashboard, Settings, Billing, Promo code (creem.io/dashboard/settings/billing) | Enter `ARCTICEXPRESS26`. This gives 10,000 dollars of volume with no CREEM fee and, per the sponsor page, turns live payments on. | 1 min |
| 3 | Dashboard, switch "Test Mode" OFF (toggle at the bottom of the left sidebar) | Check that the dashboard now shows live mode and does not ask for a review before selling. If it still says a review is needed, go to the CREEM people now. | 1 min |
| 4 | Dashboard, live mode, Products | Create one product by hand, 1 euro, open its product link on your phone. Do not pay it yourself for the score (team payments do not count). It is enough to see a real card form with no "test mode" banner. | 3 min |
| 5 | Dashboard, live mode, Developers (creem.io/dashboard/developers) | Create a live API key (starts with `creem_`, not `creem_test_`). Give it to the lead for Vercel as `CREEM_LIVE_API_KEY`. Never paste it in chat, in a task file or to an agent. | 2 min |
| 6 | Same page, Webhooks | Add a webhook: address `https://findland.app/api/creem/webhook`, event `checkout.completed`. Copy its signing secret (`whsec_...`) to the lead as `CREEM_LIVE_WEBHOOK_SECRET`. | 2 min |
| 7 | Lead, Vercel | Set `CREEM_MODE=live`, `CREEM_LIVE_API_KEY`, `CREEM_LIVE_WEBHOOK_SECRET`, `TEAM_EMAILS` (all four team emails, comma separated), redeploy. Only after pay1 says the code is shipped. The products are created in the live store by our code on the first checkout, so no product has to be made by hand. | 5 min |
| 8 | Dashboard, live mode, Balance, Payout Account (business details, identity check, bank account) | Needed for PAYOUTS and to lift the 2,000 dollar cap. Not needed to sell today. Start it tonight or tomorrow. Review takes 1 to 2 working days. | 15 min to fill in, days to approve |

Steps 1 to 6 are about 12 minutes. Nothing in them takes hours, if the sponsor page is right.

### Things that can stop us, and what I do about each
- **What we sell must be allowed.** CREEM allows software and digital goods. "Services of any kind" and
  "Advertising ... on websites" are on the restricted list (strict checks, track record needed). DECIDED by
  the lead: "featured, shown first" is dropped. The business product is only the confirmed listing, sold as
  software access. Both product texts on CREEM say "software access".
- **No money for a tour or a booking may pass through CREEM.** Physical goods are prohibited and collecting
  for other merchants is prohibited. We only sell our own software. Both products respect this.
- **The review checklist (for payouts later):** a site on our own domain (findland.app, ok), a Privacy Policy
  and Terms of Service on the site (we have none today, I add /terms and /privacy with step 3), prices
  visible (/pass and /owners show them), a support email on the site (bookings@findland.app exists: the
  owner must confirm someone reads it).
- **Test and live do not share data.** Products, customers and webhooks from test mode do not exist in live.
  The code creates the live products itself with fixed ids, so the switch is only the variables in step 7.
- **Fees after the free volume:** 3.9% + 0.40 per sale. Payouts on the 1st and 15th, minimum 50.
- **What counts for the score:** only payments in live mode after 08:20 from people outside the team, other
  hackers, staff and sponsors. /sales will count exactly that from CREEM itself.

## Variables the lead sets on Vercel (after the owner says go)
Nothing is needed for test mode: everything below has a safe default.
- `CREEM_MODE=live`, `CREEM_LIVE_API_KEY`, `CREEM_LIVE_WEBHOOK_SECRET`: all three, or the site stays in test mode.
- `TEAM_EMAILS`: comma separated emails of the four of us. Their payments are left out of /sales.
- `PASS_GATE=on`: optional. Default off, everything free as now.
- `PASS_AURORA_EMAIL=on` plus `EMAIL_FROM` on a domain verified in Resend (and the existing `RESEND_API_KEY`):
  optional. Without all three the northern lights email is off, the checkout shows no tick box and /pass does
  not promise it. `onboarding@resend.dev` cannot send to buyers, so a verified domain is a must. With the
  email on, `CRON_SECRET` must be set too: the evening job is refused without it.

## Links the owner can send in a message
- Traveller: https://findland.app/pass (page) or https://findland.app/pass/buy (straight to the CREEM checkout).
- Business: https://findland.app/owners/listing?doorId=THEIR-ID (the "Confirm listing" button on /owners gives it).
- Jury: https://findland.app/sales
- Prices: `src/pay/prices.ts`, one line each (`cents: 500`, `cents: 1900`).

## Shipped (all on main, all checked on findland.app)
1. b644a00 this file with step 1.
2. d45ba9a the switch: `src/pay/mode.ts` (test unless CREEM_MODE=live AND a live key AND a live webhook secret),
   `src/pay/creem.ts`, the webhook at /api/creem/webhook checks the signature with the secret of the mode the
   site runs in (a test event on a live site can never fulfil a sale), and the label "Test mode: no real money
   is taken" on /pass, /pass/thanks, /owners/listing, its thanks page, /sales and the wallet top up on the claim
   page. The demo farm's credit wallet (`src/creem`) is untouched and stays on the test API.
3. f03e2c2 the Findland Pass: /pass, /pass/buy, /pass/thanks with the code, optional `pass` argument on
   check_availability and price_outlook, new tool findland_pass, the gate behind PASS_GATE (off), the northern
   lights email (off until the variables above), /terms and /privacy.
4. fab173e /sales.
5. 84e03bb the confirmed listing: /owners/listing, "Confirm listing" on /owners, `confirmedByBusiness` in
   find_businesses, get_door and request_booking.
6. tasks/NOTE-for-mcp-server-pay1.md for Ioan.

## Checks I ran, with what came back
- `pnpm dlx tsx --test src/pay/*.test.ts`: 18 tests, 18 pass (run again after the review fixes). Among them: with no live variables, and with any
  one of the three missing, every call goes to test-api.creem.io with the test key; with no key nothing is
  sent; a test-signed webhook on a live site answers "ignored"; an order exists only when CREEM says paid.
- `pnpm check` green on every ship (the ship runs it).
- Real test purchase of the pass (CREEM test card 4111..., in a browser): https://findland.app/pass/buy gave
  303 to creem.io/test/checkout, paid, landed on /pass/thanks, code `FL-PCTV-JD6Q`, valid until 3 January 2027.
  On the live site: findland_pass with that code answers `valid: true`; a made-up code answers `valid: false`.
- /pass/thanks with a made-up checkout id: "Waiting for the payment", no code. With none: "No payment found".
- Real test purchase of a listing for our own demo farm (door-demo-husky): live get_door now carries
  `confirmedByBusiness` with the note "Made with a TEST payment".
- Listing form refusals: a link on another host, a phone we do not hold, no tick: each sent back with a plain
  reason and no checkout made. Tried only against our own site. No real business site was touched.
- https://findland.app/sales: "Mode: TEST", 0 orders, 0.00 €. With `?preview=test` it lists my two test
  payments, marked "not counted".
- https://findland.app/api/pay/aurora-email: `{"on":false,"sent":0}`. No email was sent to anyone.
- POST to the live webhook with no signature: 401.

## Independent review (reviewer agent, after the ships) and what I fixed
- FIXED, the big one: CREEM names its live mode "prod", my check expected "live". Every real buyer would have
  paid and seen "Waiting for the payment" for ever. Now mapped, with a test on a "prod" checkout.
- FIXED: free text could be stored as a business's phone when we held no number. Now a phone is taken only when
  we hold one and it matches, and the stored value is always ours.
- FIXED: a link on a shared booking host (moder.fi, dinnerbooking, tableonline and others) could point at
  another business. Now only the business's own website host is matched. A vendor page is taken only as the
  exact address we read.
- FIXED: a test payment no longer shows "confirmed by the business" on a real business. In test mode only our
  own demo farm shows one, marked as a sample.
- FIXED: the email job needs CRON_SECRET while the email is on, and one night is one key (no second email
  after midnight). The stop link now deletes the address from both stored records.
- FIXED: a pass code is no longer written to the tool log.
- LEFT: two buyers fulfilled in the same second can drop one from the list used for the northern lights email
  (the pass itself works). Low risk at today's volume.
- LEFT: /sales makes its CREEM calls one after another with no cache. Fine for tens of sales.
- The review found no way for a test key, test webhook or test payment to unlock anything on a live site.

## Not done, and thin spots
- LIVE MODE IS NOT TESTED. I never used a live key. The first real payment is the test: after the lead sets the
  variables, check that /pass has no test label, /sales says "Mode: LIVE", and the first buyer gets a code.
- Whether the sponsor code really turns live payments on without a review is known only from the sponsor page.
- The webhook is a backup only. The code is given on the thanks page, by asking CREEM. If a buyer pays and
  closes the tab before the redirect, the live webhook (owner step 6) stores the order, but they see no code:
  they must write to bookings@findland.app. We cannot put the code in CREEM's receipt.
- The test webhook on Vercel listens only to credit events, so in test mode the webhook path for a sale was
  proven only in the unit tests.
- The northern lights email has no evening job yet: something must call /api/pay/aurora-email (a Vercel cron
  in vercel.json, a few lines). I did not touch vercel.json. Say the word and I ship it alone.
- PASS_GATE=on needs Ioan's server to send `x-findland-caller`, or all his users share one free budget (I set
  that shared budget to 300 checks a day, so nobody is blocked by mistake).
- /sales leaves out the team by exact email only (a plus alias like name+x@ gets past it, and without TEAM_EMAILS on Vercel the team is counted). Other hackers, staff and sponsors cannot be told apart by code:
  the owner must look at the rows before quoting the number.
- A confirmed listing takes only a link on the address we already hold and the phone we already hold. A
  business with a new phone or a booking page elsewhere must write to us. That is on purpose: paying does not
  prove who you are, and a stranger must not be able to point travellers to their own page.

## Lead must decide
1. Owner starts the CREEM table above now, then says go, then the lead sets the three live variables.
2. /terms promises a full refund within 14 days on request, and gives bookings@findland.app for help. Confirm
   both, or tell me the words you want. Refunds are made by the owner in the CREEM dashboard.
3. PASS_GATE on or off for the pitch. My advice: off today. A stranger hitting a paywall on the train costs
   more than it earns, and the pass still sells as support plus unlimited checks later.
4. The northern lights email: set up a Resend domain today, or sell the pass without it. The page is honest
   either way.
5. Build the prepaid credits below or not.

## Design, no code: prepaid credits per tool call (owner decides later)

**Who buys:** a travel agency, a hotel front desk, or another AI agent that calls Findland many times a day.
**What they buy:** a credit pack through CREEM, one payment, no subscription: 10 euros = 1000 credits (1 credit
= 1 cent, the unit CREEM's own credit ledger uses). They get a key. Each paid call takes credits:

| Call | Credits |
| - | - |
| search, profile, northern lights outlook | 0 |
| live availability check | 2 |
| price history | 2 |
| weekend plan (several checks in one answer) | 20 |

**Flow:** 1) /credits page, "Buy 1000 credits for 10 euros", CREEM checkout. 2) The thanks page shows a key
(`flk_...`) once. 3) The buyer gives the key to their agent as a `key` argument (the same idea as `pass` today).
4) Each paid call: read the balance, run the tool, take the credits with the call id as the repeat safe key,
so a retry never pays twice. 5) Empty wallet: a plain answer "no credits left" with the top up link, the same
shape as `passNeeded` today. 6) /credits?key= shows the balance and the last calls.

**Already there, reused as is:**
- `src/creem/creem-wallet.ts`: a credit pack product made from code (`packProductId`), a CREEM customer and
  credit account per wallet (`accountIds`), `topUpLink`, `balance`, and `charge` with a repeat safe key. Today
  the wallet is keyed by a door id and charges per booking. The CREEM calls are the same for a key.
- `src/creem/webhook.ts`: the `credits.granted` and `credits.consumed` events, signature checked, repeats ignored.
- `src/pay/mode.ts`: the test or live switch. `src/pay/orders.ts`: paid checkout to a stored order and code.
- `src/pay/gate.ts`: the wrapper that takes an argument off a tool call, checks it and answers in plain words.
- `src/safe/limits.ts`: limits per caller, still needed on top.

**Missing:**
- The wallet talks only to the test API (`src/creem/creem-api.ts`). To take real money it must use the switch
  in `src/pay/mode.ts`. This is the one risky change: the demo farm's wallet must stay in test mode on stage.
- A wallet keyed by buyer key, not by door: about 60 lines next to CreemWallet.
- Key issue and storage (a hash of the key, never the key), the /credits page, the price table in
  `src/pay/prices.ts`, the debit in the gate wrapper, a low balance line in answers.
- A "weekend plan" tool does not exist yet. Without it only checks and price history can be metered.
- CREEM rule to respect: credits may be spent only inside our own product and are never paid out. This fits.
- Fee: CREEM takes 3.9% + 0.40 per sale after the free volume, so no pack under 10 euros.

**Size:** about half a day for one agent, plus a real test purchase. **Risk:** low in the code. The open
question is demand: ask two agencies or a hotel desk before building.
