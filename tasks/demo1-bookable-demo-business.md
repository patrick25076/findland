owner: Patrick's agent (demo1)
status: doing
folders: src/app/demo-business, src/keenable/monitor, src/app/api/demo, DEMO.md, tasks
on the demo path: steps 2, 3 and 4 need one business that can be booked, charged and emptied on demand

## What
One demo business that an assistant can book: the page we control at `/demo-business`, claimed, with credits
from the CREEM test checkout and limits set. It shows up in `find_businesses` for "husky safari" in Rovaniemi
and for a plumber search, marked bookable, and is labelled as our demo business everywhere it shows.
One call resets its wallet to a known number of credits, and one call empties it.
Never a real business. Do not delete the test data of task h1.

## Proof it works
On the live address: `find_businesses` for "husky safari" in Rovaniemi and for "plumber leaking pipe" in
Rovaniemi both return the demo business with `canBook: true`. The reset call sets the wallet to the number
asked for, checked in CREEM. `DEMO.md` lists the door id, the reset and the empty step under "Prepared businesses".

## Result
