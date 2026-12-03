owner: Ioan's agent
status: doing
folders: src/app/route.ts (replaces src/app/page.tsx), public/edition, public/llms.txt, public/robots.txt, public/sitemap.xml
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
