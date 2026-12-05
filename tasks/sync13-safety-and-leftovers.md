owner: Ioan's agent (sync13)
status: done
folders: mcp-server/ (tools.py, board.py, fmi.py, sights.py, townnow.py, towns.py, fixtures.py, README.md, tests);
  src/ (at Ioan's request, see tasks/NOTE-for-patrick-safety-fixes.md): recommend/score.ts, atlas/board.ts, atlas/plan.ts,
  app/copy, spot/tool.ts, aurora/tool.ts, recommend/eat.ts, app/api/mcp/tools.ts, prices/outlook.ts, compare/answer.ts,
  app/api/mcp/route.ts
on the demo path: yes

## What
- App (Patrick's code, his note lists each change): children's safety in recommend and plan; /copy shows only the
  matched facts; aurora_spot capped at 120 km; aurora_outlook says when MET Norway disagrees; holiday hours; a town
  search returns only that town; price_outlook names the tour and the Christmas price; compare flags a price read
  on another tour's page; logging never turns an answer into an error.
- Connector: whats_on links to another town's own events page; snow depth for every town with a sensor; airport
  trips with no timetable link to Finavia's page; Santa Park position from OpenStreetMap; Wikidata at most 2 at
  once and Retry-After honoured; FMI budget; readable train names; cut text ends with "…"; findland_pass offered,
  its code never logged or kept.

## Result
Connector make check (399). App: pnpm check, all app tests 402 of 404 (the two old stale tests).
- whats_on for another town: "listed on its own events page (linked below)"; README counts 34 tools.
- An app tool whose name says it moves money (pay, buy, charge, card, wallet, checkout, purchase, refund, invoice, billing, subscribe) is never offered by the connector; findland_pass stays.
- From the website session: the now card named every town's camera "Santa Claus Village" (now each town's own camera); an overnight coach says the arrival day ("Sat 5 Dec 09:34 → Sun 6 Dec 17:46"). Cards v19.
- Card preview: samples for every board tool (whats_on, sights, parks, bus, coach, ski, ice, how busy, Levi now) and a 900 px view, for the website captures.
- Kept home page copies (Time Machine): the full text of 24 businesses' pages (48 copies) left the public repo. Only what we matched (phone, service names as short quotes) is published in data/time-machine/rovaniemi-matches.json, which the /copy pages read. The full copies stay on Ioan's machine in data/time-machine/private/ (gitignored); scripts/time-machine/steady.ts writes there on a rebuild. They remain in git history until a history clean-up after the event (no force push today).
- From Patrick's final2 notes: an app refusal for a read says why in our words (outdoor places are Rovaniemi only; a fixed-choice argument names its values); an answer that covers Rovaniemi only, or another town than the one asked, says so first; a business whose own pages name another of our towns shows "(based in Rovaniemi)". The empty whats_on answer matched a deploy swap (that path makes no outside call). /stats (src/stats, at Ioan's request): ChatGPT or Claude calling the app directly is a call, never a caller by its server address.
- local_tips takes a town; tips asked for another town say they are about Rovaniemi.
- A place argument a tool has no field for (read from the tool's own schema: recommend, plan_weekend, price_outlook, get_there, aurora_outlook...) is left out and the answer starts "FindLand holds this for Rovaniemi only for now, not Levi." Before: recommend quietly answered for Rovaniemi, the others were refused as malformed.
- mcp-server/README: where each tool works (any of the 20 towns, or Rovaniemi only and says so), from the live Levi check.
- Rovaniemi-only tools asked about another of the 20 towns answer with what FindLand holds there (THIN: businesses, weather, sights, parks, the town now; aurora_spot at the town's position; get_there names its airport). README: a "Day two: all of Lapland" section (at Ioan's request) and the connector README updated.
- The other-town search keeps the traveller (children's ages), and with a child says age limits are not on record for most of that town's operators yet: ask each before booking.
- 5 December, after the event (at Ioannis's request): read-only by default in the app and the connector (FINDLAND_READ_ONLY=0 reopens); Keenable shares one per-second budget across server instances and refuses when the shared store is down; a paid service's daily cap is counted before the call; a booking request is held when the store is down; 30 lint errors fixed (a helper agent); the two stale tests point at data that fits; the 3 held guides published (their sources answer again); Patrick's 7 task files closed.
- After the event: a paid pass is always put in the index, also when a retry follows a failed write (index first, order record last; a kept order re-checks its index); a northern lights email counts as sent only once Resend accepts it (the idempotency key keeps a retry from sending two). Tests in src/pay/orders.test.ts fail on the old code.
- The connector's instructions and request_booking no longer guess a missing day, time, party size or name (they ask); while read-only, the instructions' booking paragraph says FindLand books nothing and gives the business's own link. An audit test that booked "tomorrow" failed on Saturdays (the sample business is closed on Sundays): it now books the next open day.
