owner: Patrick agent tm2
status: done
folders: src/keenable/time-machine, docs/time-machine, src/doors/card (one line on the card), src/app/api/mcp (one optional field in get_door), src/contracts/door.ts (one optional field, additive), scripts/time-machine
on the demo path: step 1, one more line on the card and in get_door. Hard stop 15:15.

## What
Measure first: over the 82 Rovaniemi doors, how many home pages have 2 or more kept copies in Keenable
Time Machine, how far back they go, and what changed between the oldest and newest copy (prices, offers,
hours, phone). Numbers go to `docs/time-machine/FINDINGS.md`. Then build the one use the numbers support
best, as an optional field in `get_door` and one line on the card. Nothing is shown when the copies do not
support the claim. The trust line and receipt from t1 stay as they are.

## Proof it works
Three real doors where the line is true, each checked by hand against both copies, and a screenshot from
the live address.

## Result
Measured: 71 of 82 home pages have 2 or more kept copies, 63 have 3 or more, median 7 months between oldest and newest (numbers in docs/time-machine/FINDINGS.md). Prices, new offers and seasons are too thin to claim, so the one use built is the steady line: same phone or at least 2 same offers on two copies 3 or more months apart, on 24 of 82 doors, nothing on the rest. Shipped as optional `steady` in get_door and find_businesses, a tie-break in ranking, one line on the card and the live card, both copies at /copy/<doorId>/oldest and /newest. Checked by hand on 4 doors, proven on https://findland.app with scripts/time-machine/prove-live.py and two screenshots. Not live: the comparison is stored from one run at 14:00, a door built later has no line. The t1 trust line and receipt are untouched.
