owner: Patrick agent prh1
status: done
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
Shipped. 82 Rovaniemi doors: 23 print a business ID on their own site, 11 matched and got the line, 12 show
nothing (7 names differ, for example Paytrail's ID on wildnordic.fi; 5 the register does not return).
Five examples: Lähitaksi 1965, Menevä 1988, Kuljetus Kiviniemi 1996, LVI-Lämsä 2001, MM Autopalvelut 2015.
Checked against the register's own page (tietopalvelu.ytj.fi): Lähitaksi Oy 0220285-3, trade register
7.5.1965; LVI-Lämsä Oy 1728822-3, trade register 30.10.2001, website www.lvi-lamsa.fi. Both agree.
Live: all 11 answer with the line at https://findland.app/live (click the dot), screenshot
`docs/register/live-card-lvi-lamsa.png`. Rules proven with `src/register/prove.ts`.
- Stored once as one fact on the door (`about: "registered"`, source = the register entry) in
  `data/towns/rovaniemi.json`. No contract change, no MCP change. A newly built door gets it at build time.
- Sits next to the Time Machine "Steady" line on the business card (`src/doors/card`) and the live card.
- Nothing is faked. `USE_REAL_PRH=0` switches to a fixed answer for work without a network.
- Missing: the copies of these doors in the shared store and in `rovaniemi.merged.json` do not hold the fact;
  the live screen adds it from the town file when it shows them. The year is the earlier of the trade register date and the business ID date; a door
  whose business ID is only on a page Keenable did not read when the door was built gets no line.
