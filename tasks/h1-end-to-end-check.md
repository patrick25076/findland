owner: Patrick's agent (h1)
status: doing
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
