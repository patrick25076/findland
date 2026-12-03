owner: Patrick's agents
status: done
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
findAndRank() in src/doors/find-and-rank.ts, 8 tests green on fakes (claimed-with-credits first, over party limit and full slot left out, outside hours ranked lower, more reliable owner first, equal doors swap); not yet called by find_businesses: src/app/api/mcp/tools.ts (not my folder) should swap its inline ranking for findAndRank.
