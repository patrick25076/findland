owner: Patrick's agent (agent-r1)
status: done
folders: src/owner-channel/router
on the demo path: step 2 (how a request reaches the owner)

## What
One function decides how a booking request is delivered, per business, from what Keenable found on its site
and what the owner chose when claiming. A browser agent is used ONLY where nothing easier exists.
`chooseChannel(door)` returns one of, in this order:
1. `link`: the owner's confirm page. Always available for a claimed door. The default.
2. `call`: the voice agent phones the owner. When the owner chose it, or the door's `bookingMethod` is phone.
3. `form`: a browser fills the business's own web form. ONLY when `bookingMethod` is `web_form`, no phone or
   email was found, and the owner switched it on at claim. Never for unclaimed doors.
4. `none`: `bookingMethod` is `online_booking_system`. The business is already bookable online: the assistant
   gets the link to that system with its source, and we send nothing and charge nothing.
Unclaimed doors always return `none` with "information only". Every decision is written to the log with its
reason ("phone found on /yhteystiedot, owner chose call"). The card and `/live` show "Requests reach this
business by: link / call / form".
The form channel itself is built in `browser/` (tasks cu1 and b3): import it, do not rebuild it.

## Proof it works
Tests for one door of each kind, plus unclaimed, plus web_form with a phone (must be call or link, not form).
On the live address the card of three real doors shows the right way and the log shows the reason.

## Result
Shipped in `src/owner-channel/router` (69a487f): `chooseChannel(door, { formOn })`, `reachLine(door)` for the card text, and `createRoutedChannel({ store, link, call, form })`, an OwnerChannel that logs the reason and falls back to the confirm page. 13 tests pass (`pnpm dlx tsx --test src/owner-channel/router/router.test.ts`), and `prove.ts` gives the right way for the 82 real Rovaniemi doors in `data/towns` (31 link, 12 call, 1 form, 38 none).
BLOCKED, not done: the live proof needs changes outside this task's folders, so nothing on findland.app shows the line or logs the reason yet. Needed from the owners: (1) `src/services/index.ts`: wrap `channel` in `createRoutedChannel`; (2) `src/doors/card/door-card.tsx` and `src/app/live/live-screen.tsx`: render `reachLine(door)`; (3) `src/contracts/door.ts` and the claim page: an optional "form switched on" field, until then `formOn` is always false; (4) `src/app/api/mcp/tools.ts`: return `chooseChannel(door).bookingLink` for online doors and skip the request. The form channel (cu1) is not shipped yet, so `form` falls back to link.
Finished in task w1 (3 December, 14:10): the router is wired into `src/services`, the line shows on the card and `/live`, `formOn` is on the door and the claim page, and the MCP tools return the chosen way.
