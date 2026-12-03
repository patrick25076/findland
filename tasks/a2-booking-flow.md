owner: Patrick's agent (a2)
status: doing
folders: src/flow
on the demo path: steps 2, 3, 4

## What
One state machine for a booking: requested, sent_to_owner, confirmed / declined / counter_offer, in_window,
charged / cancelled, and refused (wallet empty, door off, outside the owner's limits). It talks only to the
interfaces from `src/contracts`. Confirm holds one credit. When the window ends (length from an env value,
20 seconds for the demo) it charges once, using the booking id as the repeat-safe key. Cancel inside the
window releases the hold. Every step writes a LogEvent.

## Proof it works
Tests on fakes for: the happy path, a cancel inside the window (wallet unchanged), a second charge attempt
for the same booking (no second charge), an empty wallet (refused), a party larger than the limit (refused).

## Result
