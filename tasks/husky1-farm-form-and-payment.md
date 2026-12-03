owner: Patrick's agent (husky1)
status: doing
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
(filled when done)
