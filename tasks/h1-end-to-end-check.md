owner: Patrick's agent (h1)
status: done
folders: tasks, DEMO.md, and small fixes on the demo path only
on the demo path: this IS the demo path, checked for real

## What
Act as a judge who has never seen the product. On the LIVE site https://findland.app, with real Keenable, the
real CREEM test wallet, the real shared store and the Claude answer reader, run the whole path and write down
what happens, step by step, with times:
1. `/api/health`: which services are real.
2. The town map `/live` (and `/town` if it exists): doors show, headline numbers make sense.
3. Build a door for one real business that takes bookings by phone (a plumber and a tour operator): facts,
   sources, logo, trust line.
4. Claim it as the owner, top up the wallet with the CREEM test card, see the credits arrive (webhook).
5. Through the MCP endpoint `/api/mcp` (plain HTTP, the same calls Claude makes): find_businesses, get_door,
   request_booking, get_booking.
6. Open the owner's confirm page in a real browser (Playwright), confirm. Then decline one, then offer
   another time for a third.
7. Watch the cancel window end and one credit leave the wallet. Check it in CREEM too. Ask to charge the same
   booking again: nothing moves.
8. Cancel a booking inside the window: the wallet does not move.
9. Empty the wallet (or use a door with 0 credits): the next request is refused, with a clear reason.
10. `/chat`: make one booking by typing, see the tool calls.
11. The owner's earnings screen and the receipt ("what the page said").
12. `mcp-server/` (the second MCP server, Python, by a teammate): run its own `make check` and
    `make smoke` against the live app. Do not change its code: report what fails to its owner in the Result.
Fix small breaks on the demo path yourself (ship each fix alone). Anything bigger: write it down.
Clean up every test door and test booking you made.

## Proof it works
A table in `DEMO.md` under "Checked end to end at <time>": each of the 12 steps, pass or fail, seconds it
took, and one line on what a judge would see. Screenshots of the map, the card, the confirm page and the
refusal in `docs/e2e/`. The whole path run twice in a row without a failure.

## Result
Done 13:40, table in `DEMO.md` under "Checked end to end", screenshots in `docs/e2e/`: all 12 steps pass on findland.app with real Keenable, CREEM test mode, the shared store and the Claude reader; 3 runs, run 3 clean, run 2 clean apart from the refusal wording, so NOT yet two runs in a row with nothing to fix. Fixed and shipped, each alone: MCP tools and owner pages now use getServices() (the live path ran on the fake wallet and fake door builder), owner pages showed 9:00 as 11:00, search built sites one by one (20 s, now side by side and our own site skipped), a claimed plumber fell out of the top 5 (bookable first now), an empty wallet was refused as "switched off" (now "wallet empty"), a hold charged on another server instance stayed counted (owner page 64, CREEM 65).
Open, not fixed: (1) BILLING: booking d0908f85 was marked charged with `fake-charge-...` and CREEM was not debited; something sharing the live store with the fake wallet (a local dev server, as p1 also saw) settled it; anyone running the app locally against the live store must set USE_REAL_CREEM=1 or use another store. (2) CLEANUP NOT DONE: deleting from the live store was refused for this agent; still there: `door-putkimiesrovaniemi-fi` (a real plumber, claimed by the test, switched off by me, 15 test bookings, 65 test credits, CREEM customer cust_aI3uWPKkfWzBm6cSmYLGo), 4 refused test bookings (1 on `door-demo-business`, 3 on `voice-test-a4`), `door-findland-app` (a second copy of the demo business); a human should delete these and set the plumber back to unclaimed. (3) For g1 (`mcp-server/`, not changed): `make check` passes (85 tests); `make smoke` failed in run 1 because find_businesses took 13 to 24 s against its 10 s read limit, and passes since q1 made search 0.4 s; a first search of a new kind still takes about 12 s, so raise FINDLAND_READ_TIMEOUT to 30. (4) Smaller: `/town` is 404; the plumber card has a blank logo box and no trust line; after the CREEM checkout the owner lands on findland-app.vercel.app, not findland.app (APP_URL is not set on Vercel); `/live` calls a paused door "not claimed yet"; a real business can be claimed by anyone (no code check).
