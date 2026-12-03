owner: Patrick's agent (agent-wire1)
status: done
folders: src/services, src/contracts, src/owner-channel, src/app, src/doors/card, src/keenable/monitor, browser/boat, next.config.ts, .env.example, DEMO.md
on the demo path: step 2 (how a request reaches the owner), plus the optional browser form visual

## What
Finish what r1 could not, and show the browser form channel. Wire `createRoutedChannel` into the services,
add the owner's form switch (`formOn`), show "Requests reach this business by: ..." on the card and `/live`,
return the chosen way from the MCP tools, and fill the demo form on a boat cloud machine from a server route.
A second demo door `door-demo-form` takes requests only by web form: a booking request opens a boat browser,
`/live` embeds its live view, then shows the before and after screenshots. Hard stop 15:15.

## Proof it works
On https://findland.app: a request to `door-demo-form` shows the browser working on `/live` and ends on the
form's receiving page; a request to `door-demo-business` still goes to the confirm link; the 13 router tests pass.
Three boat fills against the real form, with times.

## Result
Shipped and proven on https://findland.app at 14:10 (9dce670, 4e8c013, bd7d29b).
- Router wired: `getServices().channel` is `createRoutedChannel` (link = confirm page, call only when the voice
  service is on, form = boat). Every request logs the way and the reason.
- `formOn` on the door (optional, default off) and a switch on the claim page. `chooseChannel` reads it.
- "Requests reach this business by: ..." shows on the card (`/earnings/<door>`) and on `/live`.
- MCP tools: `get_door` and `find_businesses` return optional `requestsReachBy` and `bookingLink`,
  `request_booking` returns optional `sentBy`. No name or shape changed. `mcp-server/` not touched.
- Form channel with no service of ours: `BoatFormChannel` calls `POST /api/form/fill` (maxDuration 120), which
  answers at once and runs `browser/boat/driver.ts` after the response. Allowed: only `door-demo-form` and only
  the form at https://findland.app/demo-business/contact. Any other door with the switch on gets the confirm page.
  A booking is filled once. Without `BOAT_API_KEY` nothing is pretended: the confirm page is used and the log says why.
- `door-demo-form` (Koski Sauna Repair, Findland demo business): web form only, formOn, 3 credits a booking,
  30 test credits, reset from `/demo-business/reset` (second block) or `/api/demo/reset` with `doorId`.
- `/live`: the boat desktop is embedded while the browser types, then the before and after screenshots show
  (large for 15 seconds, small for 90). It stays whatever business is in focus.

Proof run, all on the live address:
- Three requests to `door-demo-form`: `sentBy: form`, the browser showed on `/live`, fills took 18.1, 17.7 and
  17.5 s, each ended on the receiving page with all values. One was then confirmed by the owner link from the
  form message and went to `in_window`. Two more fills from the cloud machine: 27.5 s (25 ms a key) and 16.4 s.
  Table in `docs/boat/FINDINGS.md`, screenshots `docs/live/form-fill-running.png` and `form-fill-proof.png`.
- A request to `door-demo-business`: `sentBy: link`, log line "by link: no phone found, owner chose link",
  confirm page answers 200. Cancelled after the check.
- The 13 router tests pass. `pnpm check` green on each ship. boat machine list empty at the end.

Ran: 1 check, 2 real run, 3 shipped and live, 4 this file and DEMO.md.

For the human:
- `BOAT_API_KEY` is already set on Vercel (`/api/form/fill` answers `boatKey: true`). Nothing to copy. The name
  was already in `.env.example`.
- The form page and its receiving page still say "Koski Plumbing" while the door is "Koski Sauna Repair". The
  door has its own name so it never shows up for "plumber" and the main demo's first result stays the same.
- The live view address lets anyone who has it use the machine's desktop until the machine is deleted (about
  15 seconds). `/live` is public, so it is public for those seconds. The machine has none of our secrets.
- In an automated (headless) browser the embedded live view ran a few seconds behind. Check it once on the
  stage laptop.
- A fill is 18 s, not 9: the 9 s in the lab was a copy of the form inside the machine and no wait for viewers.
- Not done: the fee line in the log still says "1 credit" for a 3 credit door (older issue in `src/flow`).
