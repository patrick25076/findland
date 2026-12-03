owner: Patrick's agent (husky1)
status: done
folders: src/app/hankikoira-husky-farm (new), src/demo-husky (new), src/payment (new), src/contracts (additive), src/owner-channel/form, browser/boat/driver.ts (allow-list only), src/keenable/monitor/demo-reset.ts, src/keenable/client.ts, src/doors/keenable-door-builder.ts (payment sentences, one page read), src/app/api/demo, src/app/demo-business (reset page block, husky offer off the plumber page), src/demo-aurora, src/app/kuura-aurora-tours/pay (new), src/app/api/mcp/tools.ts (optional fields only), src/app/(owner)/claim and r and earnings (one block each, no restyle), DEMO.md, tasks
on the demo path: step 2 (a request that goes through a business's own web form) and the answer to "how does the guest pay"

## What
1. A third demo business: a husky farm near Rovaniemi with its own page and a booking form on findland.app.
   Profile built by the door builder (Keenable reads the page), reached by its web form through the existing
   boat form channel, 5 free bookings, first for "husky safari" and "husky farm", resettable.
2. How the guest pays. We never take the guest's money. Optional `howToPay` on the profile (on arrival, the
   business's own payment link, or "the business will send payment details"), payment and cancellation
   sentences from the site kept as facts, and one pay block on the confirmed booking (MCP, confirm page, receipt).

## Proof it works
On https://findland.app: a request to the husky farm fills its form and the receiving page shows the values;
`get_booking` after confirmation shows the pay block with the right total for 2 people; the claim page saves
a payment link.

## Result
Done on https://findland.app, six ships (274a432, 9081385, 6ee6601, c4da88a and two for this file).

Part 1, the farm:
- Hankikoira Husky Farm, https://findland.app/hankikoira-husky-farm: three offers with prices per person,
  hours, where it is, payment and cancellation sentences, a booking form (name, phone or email, tour, date,
  time, people, message) and the honest last line. No payment on the form. The name is made up: a web search
  found no business called Hankikoira.
- The form posts to `/hankikoira-husky-farm/received`, which shows what arrived and keeps the last 20 requests.
- Door `door-demo-husky`, built by the door builder: `KeenableDoorBuilder.buildFromPage` reads the one page
  live with the builder's own schema. Ours on top: the id, claimed, form switch on, limits 8 to 18, fee 3.
- Form channel reused, nothing rebuilt: one allow-list (`src/owner-channel/form/allowed-forms.ts`) now holds
  the farm's page next to the old demo form, and `browser/boat/driver.ts` allows exactly those two addresses.
- 5 free bookings as open1's rules give them to a claimed business: 15 credits at 3 per booking. A claimed
  door is also what puts it first: `find_businesses` ranks claimed bookable businesses before the rest.
- Reset: last block on `/demo-business/reset`, or `POST /api/demo/reset` with `doorId: door-demo-husky`.
- The plumber's page no longer lists a husky safari, so the farm is the only demo business for that search.

Part 2, payment:
- Contracts, additive: `src/contracts/how-to-pay.ts`, `src/contracts/pay-block.ts`, `Door.howToPay` (optional).
- The door builder keeps a payment sentence and a cancellation sentence from the business's own pages as
  facts (`payment`, `cancellation`) with their source. This applies to every profile built from now on.
- `/api/mcp`: `howToPay`, `paymentTerms`, `cancellation` on a business, `pay` on a confirmed booking.
  Note for the teammate: `tasks/NOTE-for-mcp-server-payment.md`. `mcp-server/` not touched.
- The total is price per person times people only when one per person price for the booked offer is on the
  site. A range, a "from" price, a price not marked per person, two offers that fit, or no price: no total.
- Claim page: one field. A link is the business's own payment page (https only), other words mean on
  arrival, empty means the business sends payment details.
- Aurora: demo link to https://findland.app/kuura-aurora-tours/pay.

Proof on the live address, 3 December about 15:20:
- `find_businesses` "husky safari" and "husky farm" in Rovaniemi: `door-demo-husky` first, `canBook: true`.
- `request_booking` to the farm: `sentBy: form`. The boat browser filled and sent the form in 15.7 s and ended
  on the receiving page, which lists name, tour, date 2026-12-05, time 11:30, 2 people and the message
  (`docs/husky/form-received.png`).
- Confirmed on `/r/<id>`, then `get_booking`: `pay.whatToPay.total` 190 (2 x 95, source the farm's page),
  `howToPay.kind` on_arrival, the cancellation sentence with its source. Same block on the confirm page and
  on the receipt (`docs/husky/confirm-page-pay-block.png`, `receipt-pay-block.png`).
- Claim page of `door-demo-form`: saved https://pay.example.fi/koski-sauna, `get_door` returned
  `payment_link` with that address (`docs/husky/claim-payment-link.png`). Set back to empty afterwards.
- 46 tests pass (pay block 7, router, outreach, flow). `pnpm check` green on every ship.

Ran: 1 check, 2 real run on the live address, 3 shipped and live, 4 this file and DEMO.md.

For the human:
- After the first reset the pay option was missing from the stored farm door. Some service that shares the
  store and still runs older code rewrote the door and dropped the field it did not know. The reset now
  writes the door once more at the end. The voice service on the cloud machine is the likely one: restart it
  on current code, or a later pause or reopen of a door can drop `howToPay` again. The payment sentence from
  the site stays either way, it is a fact.
- The first Keenable read of the new page failed ("0 read"), later reads worked. The read is now tried
  three times. When all fail the reset uses the page's own texts and the live log says so.
- The aurora and plumber doors were updated in the store without a reset, so nobody's open test booking was
  cancelled: aurora has the demo payment link, the plumber lost its husky safari offer.
- The proof booking was charged 3 test credits: the farm's wallet is at 12. Press its reset before a run.
  The proof request is still listed on the receiving page until then.

