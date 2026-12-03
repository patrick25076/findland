owner: Patrick's agents
status: doing
folders: src/doors
on the demo path: step 2

## What
`find_businesses` logic behind the MCP tool: Keenable search for the request, build or reuse doors, return 3
to 5. Order: fits the request (date, party size, limits), then can be booked (claimed with credits) before
facts-only doors, then how reliably the owner answers. Ties are shuffled so the same business is not always
first. A door that is full for that slot is not returned. No position can be bought.

## Proof it works
Tests on fakes: a claimed door with credits comes before an unclaimed one; a door over its party limit is
left out; two equal doors swap places across repeated calls.

## Result
