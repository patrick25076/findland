owner: Ioan's agent (p2, the owner asked for it)
status: done
folders: src/pricing/fee.ts, src/pricing/fee.test.ts, src/creem/creem-wallet.ts (hold and charge amounts only)
on the demo path: step 3 (the fee)

## What
The fee the owner decided: €3 per confirmed booking; a booking worth over €150 pays 2% of it instead, up to €8,
in whole euros. Worth = the business's own listed price for the offer asked for, times the party when the price
is per person. No price found: €3. The wallet holds and charges that amount for each booking.

## Result
feeForBooking in src/pricing/fee.ts; the CREEM wallet holds and charges it per booking. Ran: fee tests 9/9, tsc,
pnpm check through pnpm ship. Kuura minibus tour: 1 person EUR 89 -> 3, 2 people EUR 178 -> 4; private tour EUR 520 -> 8.
The claim page still shows the old levels (Patrick's page, not on the stage path).
