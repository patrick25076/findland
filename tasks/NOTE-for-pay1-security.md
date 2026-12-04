# For pay1: security review of the payment code (sec1, 4 December)

Read: src/pay (webhook, mode, orders, gate, listing, sales, aurora-email, buy-limit, creem), src/creem/webhook.ts,
src/app/pass, src/app/sales, src/app/owners/listing, src/app/api/creem/webhook, src/app/api/pay/aurora-email.
Commits up to 39924a7. pay1's task says done, so I fixed the three quick ones myself (marked "fixed by sec1").

## What holds (checked, no change needed)

| Asked | Verdict | Where |
|---|---|---|
| Webhook signature in constant time | yes: HMAC SHA-256 over the raw body, `timingSafeEqual`, length checked first | src/pay/webhook.ts `signed` |
| The right secret per mode | yes: the live secret is tried only when the site is live, and a sale is fulfilled only when the event's mode is the site's mode. A test event on a live site answers "ignored" | `routeCreemWebhook`, `webhookSecrets` |
| No secret set | 503, nothing runs | same |
| Replayed events ignored | yes, by design: the event only names a checkout. The order is made from what CREEM's own API says about that checkout (completed and paid), and the same checkout always gives the same stored order and the same code. A replay or a made up event with a real signature changes nothing. The wallet events keep a seen list per event id | src/pay/orders.ts `fulfilCheckout`, src/creem/webhook.ts |
| No price or product id from the caller | yes: /pass/buy takes no argument, the listing form sends only doorId, link and phone. The product and price come from src/pay/prices.ts | src/app/pass/buy, src/app/owners/listing/buy |
| A stranger cannot point travellers elsewhere by paying | yes: the link must be on the business's own host or exactly the booking page we hold, the phone must be the number we hold, shared hosts are refused. A test payment confirms nothing except on the demo farm | src/pay/listing.ts |
| /sales shows no buyer data | yes: time, product name and amount only. Emails are read to leave the team out and never leave the function or the log | src/pay/sales.ts |
| Pass codes not listable | yes: no route or tool lists them. The list key is read only by the evening email job | src/pay/aurora-email.ts |
| Opening the thanks page by hand | unlocks nothing: CREEM must say paid. `no-store`, `noindex`, `no-referrer` are set | src/app/pass/thanks |
| Live key safety | a test key in the live slot never reaches the live API, a live key in the test slot is refused | src/pay/mode.ts |
| The pass code in logs | removed before the tool call is logged (`noPass`) | src/app/api/mcp/route.ts |

## Findings

| # | Severity | What | Fix | State |
|---|---|---|---|---|
| P1 | medium | /pass/stop?code= says whether a code exists, with no limit on tries, and a hit also deletes that buyer's northern lights email address from the pass. Codes are 8 characters from 31 (850 billion). At a few hundred tries a second and 100 passes sold, a guesser finds one in days | at most 20 tries an hour per address on /pass/stop, counted for every try; `no-store`, `noindex`, `no-referrer` on the page | fixed by sec1 |
| P2 | medium | The limit of 20 checkouts an hour was keyed on address plus client name, so a new client name started a new count. A loop could make checkouts until CREEM answers "too many", and then real buyers cannot pay | counted on the address alone | fixed by sec1 |
| P3 | medium | /sales reads CREEM on every load: one call per product and page, plus one per customer. A stranger who reloads it in a loop uses up our CREEM request budget, and checkouts fail while it is used up | one read is kept 45 seconds in memory per server instance, the page says when it was read (it already did) | fixed by sec1 |
| P4 | low, lead decides | The pass code is short on purpose so a person can read it out. Through the tools a guesser gets 240 tries a minute per address, which is safe at today's numbers. If more than a few thousand passes are sold, make new codes 12 characters (`passCodeFor`: 12 instead of 8; `normalPassCode` then takes both lengths) | not changed: it changes what the buyer sees | open |
| P5 | low, lead decides | `fulfilCheckout` takes the kind of product from the checkout's metadata and does not compare the amount paid with the price. Both were set by our own server when the checkout was made, so a buyer cannot change them. It matters only if someone creates a discount code or another product by hand in the CREEM dashboard | compare `order.amount_paid` with `PRICES[kind].cents` and refuse less, unless discounts are wanted | open |
| P6 | low | /api/pay/aurora-email compares the cron secret with `!==`. Not constant time. The route sends at most one email a night per pass whoever calls it | use `timingSafeEqual` when you next touch it | open |
| P7 | info | The order keeps the buyer's email for 200 days when they tick the box. /privacy should say so, and /pass/stop deletes it (it does) | check the wording on /privacy | open |

Tests for the three fixes: `pnpm dlx tsx --test src/safety/pay-guards.test.ts`.
