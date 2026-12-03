owner: Patrick's agent (clean1)
status: done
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
Done 14:05 on the live store, checked on https://findland.app. Counts before and after: 28 bookings removed (15 on the plumber, 12 on `voice-test-a4`, 1 refused E2E on `door-demo-business`), so the store went from 51 bookings to 24 (one new booking by someone else arrived meanwhile); refused E2E bookings 4 to 0; plumber log lines 145 to 0; plumber status off to unclaimed; plumber CREEM test wallet 65 credits to none (emptied, customer cut loose from the door). `voice-test-a4` and `door-findland-app` deleted. `door-demo-business` still claimed, bookable, 9 bookings of its own. `get_door` for the plumber on the live address: `canBook: false`, "The owner has not claimed this door yet", 20 facts. Guard: `src/claim/guard.ts`, 7 tests pass (`pnpm dlx tsx --test src/claim/guard.test.ts`); a wrong code on the claim page is refused and the door stays unclaimed (seen in the browser). Still faked: the code is made but not sent, so no real business can be claimed today. Backup of the removed data is with Patrick's agent session, not in the repo. Not touched, for their owners: `voice/prove.ts` makes `voice-test-a4` again if run against the live store; `/live` opens an empty CREEM test customer for any door it shows in focus; `/owners/remove` switches a door off without the code step.
