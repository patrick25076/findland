owner: Patrick's agent (agent-stage1)
status: done
folders: src/app/demo-business, src/app/api/demo, src/keenable/monitor, src/app/api/mcp/tools.ts, PLAN.md, DEMO.md, README.md, tasks
on the demo path: step 2 (a search on stage must return a business that can be booked)

## What
Four fixes from a teammate's review, each shipped alone:
1. The demo business gets the offer "Northern lights evening tour" with a price, hours 7:00 to 24:00, and is
   first with `canBook: true` for "northern lights" in Rovaniemi. It stays labelled as our demo business.
2. Optional fields in the MCP tool answers for the teammate's cards: `claimed` and how a request reaches the
   door on a door view, `charged` and the way the request went on a booking view.
3. PLAN.md and DEMO.md name https://mcp.findland.app/mcp as the public connector.
4. Root README.md: about 25 lines on what Findland does and what is real.

## Proof it works
On the live address: `find_businesses` "northern lights" in Rovaniemi returns the demo business first with
`canBook: true`; a real tool answer carries the new fields; the README renders on GitHub.

## Result
Done on findland.app, four ships (8620b12, 62b8ca6, 66386aa, d61c14d). `find_businesses` "northern lights" in Rovaniemi at 21:00 for 2 returns Koski Plumbing (Findland demo business) first with `canBook: true`, offer "Northern lights evening tour, 3 hours, per person" at €85, limits 7:00 to 24:00; a 21:00 request came back `sent_to_owner` and was cancelled. `get_door` carries `claimed: true` and `reachBy: "link"`; booking answers carry `charged`, and `request_booking` carries `channel`. PLAN.md, DEMO.md and README.md name https://mcp.findland.app/mcp as the connector.
Not done: `get_booking` and `cancel_booking` carry no `channel`, because a booking does not record the way it went (wire1's `sentBy` is worked out at request time). `claimed` is false for a paused door (empty wallet), as asked: status is claimed. `requestsReachBy` (wire1's field) now also says "link" when the router picks a call and the voice agent is off.
