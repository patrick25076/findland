owner: Patrick (agent e2)
status: done
folders: src/app/(owner)/earnings, src/doors/card
on the demo path: step 4 (what the owner sees) and step 1 (the card). Wave 2.

## What
Two small things from the one-pager.
1. Owner screen `/owner/[doorId]`: this week's confirmed jobs with their value, the fees taken, the wallet
   balance, and per booking a receipt line: the fee, the booking id, and the page version and time the facts
   came from. One big line at the top: "This week: X in confirmed jobs, Y in fees."
   The job's value is what the owner typed or confirmed, never a guess from the page.
2. The business card: one component used by `/live`, `/chat` and the claim page. Name, logo (the `favicon`
   or `image` Keenable returns), an accent colour taken from the logo, services, area, hours, and each fact
   with a small link to its source page. Unclaimed doors show "information only". Claimed doors show a
   "Request booking" button. Also a "remove my listing" link that switches the door off.

## Proof it works
On the live address, on fakes: three confirmed bookings show the right totals and receipts. The card renders
for two different businesses with their own logo and colour. Screenshots of both.

## Result
Shipped on findland.app: earnings at /earnings/<doorId> (task folder, so not /owner/), live proof 3 jobs = €515.50 and €3 fees with receipts; `DoorCard` from src/doors/card shows at /earnings/card-preview for 2 businesses with their own colours, but /live, /chat and the claim page still have to import it (their owners).
