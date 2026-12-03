owner: Patrick's agent (agent-stage1)
status: doing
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
(filled when done)
