owner: Patrick agent t1
status: done
folders: src/keenable/time-machine
on the demo path: one line on the card and one line on the receipt. Wave 3.

## What
Keenable Time Machine is ON for our key (tested 11:30).
1. Trust line on every door: call `POST /v1/time-machine/versions` `{url, from: "2025-01-01T00:00:00Z",
   collapse: "month", limit: 100}` (free, 0.2 s; never send a `to` in the future). Show "On the web since at
   least <oldest month>, <N> copies kept." Coverage varies: 8 monthly copies for one husky farm, 1 for
   another, 0 for some deep pages. With 0 or 1 copies show nothing.
2. Receipt: when a booking is confirmed, store the `acquired_at` of the newest copy of the page its facts
   came from. `whatThePageSaid(bookingId)` reads that copy with `POST /v1/time-machine/fetch`
   `{urls: [url], as_of: <that time>, content: {max_chars: 8000}}` (0.4 s, $0.004). The owner's screen links
   it as "what your page said when this was booked".
3. Claim check: the code that proves ownership goes only to a phone or email that also appears on an older
   copy of the site (when one exists), so a freshly faked page cannot claim a business.
The response of versions is a list of objects with only `acquired_at`.

## Proof it works
For three real doors: the trust line with the real oldest month, and the text of the page as it was at the
oldest and newest copy (they differ for at least one). A booking shows its receipt link and the link opens
the stored copy.

## Result
Shipped src/keenable/time-machine (trustForDoor, recordReceipt + whatThePageSaid, claimContacts, a fake), proven on 3 real doors with `prove.ts` (huskypark.fi "since at least January 2025, 9 copies", oldest and newest differ on all 3, a swapped-in phone is refused on 2 of 3, receipt copy read back); not wired yet, owned by other folders: the card line (src/doors/card), the receipt link and its route on the earnings page, `recordReceipt` on confirm (src/flow), `claimContacts` in the claim page.
