owner: Patrick agent prh1
status: doing
folders: src/register (new), src/doors (card line, one call in the builder), src/app/live (card line), scripts/town (batch run), data/towns, README.md (Data sources)
on the demo path: step 1, one more trust line on the card. An addition: booking flow, wallet, MCP tools and mcp-server/ are not touched.

## What
A "Registered company since YEAR, status active" line on the business card, from the Finnish company register's
open API (PRH, CC BY 4.0). Exact lookup only: find a Finnish business ID (1234567-8, check digit verified) in the
text of the door's own pages, call the register by that ID, and keep the answer only when the company is active
and one of its registered names agrees with the door's name. Anything else: no line. The result is stored on the
door as one fact (`about: "registered"`, source = the register entry), so it is fetched once.

## Proof it works
`pnpm dlx tsx --env-file-if-exists=.env.local scripts/town/registered.ts` over the 82 Rovaniemi doors prints how
many had a business ID, how many matched, and five examples with the year. Two of them checked by hand against
the register's own page. A screenshot of one card on the live address.

## Result
(filled when done)
