owner: Ioan's agent
status: done
folders: src/app/route.ts (replaces src/app/page.tsx), src/app/how-it-works, src/app/pricing, src/app/map, src/edition-site, public/edition, public/llms.txt, public/robots.txt, public/sitemap.xml
on the demo path: step 1 (the judge lands on findland.app)

## What
The homepage at findland.app/: the Edition design (pixel night sky, glass wordmark) with what FindLand does,
how it works, the channels (MCP, owner link, voice call, web form via boat, Keenable monitor), travel first,
owner benefits, outcome-based pricing (1, 3 or 6 euro per confirmed booking, first five free), and the
Connect steps with the live MCP address https://mcp.findland.app/mcp. The booking demo on the page uses
sample businesses and scripted owner replies, and says so. SEO: title, description, Open Graph image,
JSON-LD, robots.txt, sitemap.xml, llms.txt.

## Proof it works
`next build` green. The page loads at / with no console errors or outside requests; the sample booking runs
every path (3 safari times, booked and cancelled, counteroffer taken and declined, refusal, facts only,
sources); no sideways scroll at 1440, 1024, 768, 390 and 320 px; alt text, names, heading order and AA
contrast checked.

## Result
Replaces land1's page at / by the owner's decision (3 Dec, 15:00); land1's /owners and src/landing stay, and
/map reads land1's townCount (same numbers as /live). Pages: / (hero, logos, sample booking, owners, connect),
/how-it-works, /pricing (flat 3 euro per confirmed booking, first 5 free), /map (live dots, refreshes every 15 s
from /map/data). Mocked: the booking demo on / uses sample businesses and scripted owner replies, and says so.
