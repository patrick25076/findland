owner: Patrick's agent (clean1)
status: doing
folders: scripts, src/claim, src/app/(owner)/claim, DEMO.md, tasks
on the demo path: step 1 shows real businesses as information only; a real plumber must not look claimed

## What
The end-to-end check (h1) left test data in the live store. Clean it, and make sure it cannot happen again.
1. `door-putkimiesrovaniemi-fi` (a real plumber): back to unclaimed and information only. Remove its 15 test
   bookings, its holds and its wallet link. Keep its public facts.
2. Delete the 4 refused test bookings on `door-demo-business` and `voice-test-a4`, and the door
   `voice-test-a4` if it is only a test door.
3. Delete `door-findland-app`, a second copy of the demo business.
4. Leave `door-demo-business` exactly as `DEMO.md` describes it.
5. Guard: a door built from a real business's site can only be claimed through the ownership code step, and
   automated tests may only claim doors whose id starts with `door-demo`.
`scripts/store-clean.ts` lists and removes test data by these rules, dry run by default.
Never edit `mcp-server/`. Never create bookings on real businesses.

## Proof it works
Before and after counts from the store. `get_door` for the plumber on https://findland.app says unclaimed.
The guard's test passes.

## Result
(filled when done)
