owner: Patrick's agent (e1)
status: done
folders: src/keenable/monitor, src/app/api/keenable
on the demo path: optional fifth beat ("kept true"). Wave 2. Cut it if the proof below fails.

## What
When an owner claims a door, start one Keenable page Monitor on the page its offers came from
(`POST /v1/monitors` with `{"type": "page", "name": doorId, "page": {"url": ...}}`), and store the monitor id
on the door. A function `refreshDoor(doorId)` triggers a run (`POST /v1/monitors/{id}/trigger`), waits for it
to complete (`GET /v1/monitors/{id}/runs`), and when the page changed, rebuilds the door's facts and writes a
LogEvent "profile updated: <summary>". Every booking stores the monitor `version` and `fetched_at` that were
current when it was made: that is the receipt for "what the page said". No Time Machine (it is off for us).
Add a demo business page we control at `/demo-business` whose price comes from one editable value, so the
change can be shown live.
READ FIRST: `~/hack-kit/notes/keenable-door-findings.md`, section "Monitors on demand".

## Proof it works
On the live address: claim the demo business, change its price, call `refreshDoor`, and within 60 seconds the
door shows the new price and the log shows the change. Run it three times. If Keenable does not report the
change (my first test did not), write that under Result and stop: the beat is cut from the demo.

## Result
Proven on findland.app, 3 of 3: a price change on /demo-business (edit at /demo-business/edit) came back from Keenable as changed in 5 to 26 s; the door's offers and the log ("profile updated: Leak repair, call-out €89 to €99") updated. A run with no change logs "no change". Routes: POST /api/keenable/demo-door, /watch and /refresh, each with {doorId}. Not wired, because both live in other owners' folders: claimDoor should call `watchDoor(door.id)` from src/keenable/monitor/refresh.ts (today /api/keenable/watch is called by hand after claiming), and the booking flow should copy `pageReceipt(door)` (pageVersion, pageFetchedAt) onto each booking.
