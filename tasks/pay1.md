owner: Patrick's agent (pay1)
status: doing
folders: src/pay, src/creem, src/app/pass, src/app/sales, src/app/owners, src/app/api/creem, src/app/api/pay, one small block in src/app/api/mcp/tools.ts
on the demo path: train challenge (10 of 30 points for real sales through CREEM)

## What
Real sales through CREEM today: a live mode switch that is off by default, the Findland Pass (5 euros) for
travellers, a claimed listing (19 euros) for Rovaniemi businesses, and a /sales page for the jury.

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
| 6 | Same page, Webhooks | Add a webhook: address `https://findland.app/api/creem/webhook`, event `checkout.completed` (also `refund.created`). Copy its signing secret (`whsec_...`) to the lead as `CREEM_LIVE_WEBHOOK_SECRET`. | 2 min |
| 7 | Lead, Vercel | Set `CREEM_MODE=live`, `CREEM_LIVE_API_KEY`, `CREEM_LIVE_WEBHOOK_SECRET`, `TEAM_EMAILS` (all four team emails, comma separated), redeploy. Only after pay1 says the code is shipped. The products are created in the live store by our code on the first checkout, so no product has to be made by hand. | 5 min |
| 8 | Dashboard, live mode, Balance, Payout Account (business details, identity check, bank account) | Needed for PAYOUTS and to lift the 2,000 dollar cap. Not needed to sell today. Start it tonight or tomorrow. Review takes 1 to 2 working days. | 15 min to fill in, days to approve |

Steps 1 to 6 are about 12 minutes. Nothing in them takes hours, if the sponsor page is right.

### Things that can stop us, and what I do about each
- **What we sell must be allowed.** CREEM allows software and digital goods. "Services of any kind" and
  "Advertising ... on websites" are on the restricted list (strict checks, track record needed). The Findland
  Pass is software access, that is fine. The claimed listing at 19 euros includes "featured, shown first",
  which reads like paid advertising. I will word that product as a software tool for the business ("manage
  and confirm your listing, season access"), with featured as one part of it. LEAD DECIDES: keep "featured"
  in the paid product, or sell only the confirmed listing. The pass carries no such risk, so it ships first.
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
- `CREEM_MODE=live`, `CREEM_LIVE_API_KEY`, `CREEM_LIVE_WEBHOOK_SECRET`: all three or the site stays in test mode.
- `TEAM_EMAILS`: comma separated, left out of /sales.
- `PASS_GATE=on`: optional, later. Default off, everything free as now.

## Shipped
(nothing yet, this file first)

## Not done
Steps 2 to 5.

## Lead must decide
1. Owner starts the table above now.
2. Keep "featured" inside the paid business product or not (see above).
