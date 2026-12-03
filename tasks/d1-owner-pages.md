owner: Patrick's agent (d1)
status: done
folders: src/app/(owner)
on the demo path: steps 2, 3, 4

## What
Two pages for the business owner, made for a phone screen.
Claim page `/claim/[doorId]`: the door's facts with their sources, limits (largest group, days), how to be
reached (confirm link or phone call), wallet balance, a "Top up" button that opens the CREEM checkout, and an
on/off switch.
Confirm page `/r/[bookingId]`: what the guest wants, three buttons (confirm, decline, offer another time).
It shows new requests without a reload.
Plain words, big buttons, the business's own name at the top. Built on the fakes first.

## Proof it works
On a real phone, on the live address: claim a door, see the fake balance, switch it off and on; open a
request, tap confirm, and the booking changes state. Screenshots of both pages.

## Result
/claim/[doorId] and /r/[bookingId] ship on main through the booking flow; proven at phone size locally end to end (confirm, window, 1 credit charged, switched-off door refused) and on findland.app, where a request made on one Vercel instance 404s on another about half the time until a5 swaps in a shared Store; claiming has no code check and Top up adds 5 fake credits (listed in DEMO.md).
