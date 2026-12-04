owner: Ioan's agent (own2, the owner asked for it)
status: done
folders: src/pricing/fee.ts (texts only), src/pricing/fee.test.ts, src/app/(owner)/claim/[doorId]/page.tsx, src/app/(owner)/claim/[doorId]/actions.ts (claim fee only)
on the demo path: the claim page

## What
The owner page shows the fee as decided: 3 euro per confirmed booking, 2% up to 8 euro on a booking over 150 euro,
first 5 bookings free. No fee levels and no "move me to a lower level" button. A business claimed today gets
creditsPerBooking 3 and 15 free credits.

## Result
Ran: fee tests 9/9, tsc, pnpm check through pnpm ship, the live claim page text after deploy.
