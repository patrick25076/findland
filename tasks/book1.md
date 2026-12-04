owner: Patrick's agent (book1)
status: doing
folders: src/availability, src/app/api/availability, src/app/api/mcp/tools.ts (one block), src/app/api/mcp/route.ts (two tools), browser/boat (read only visits), src/app/live (one panel), the business page (one box)
on the demo path: the public connector, used on the train to Rovaniemi on 4 December

## What
check_availability(businessId, date, people, offer) and get_availability(checkId) on /api/mcp: is a real Rovaniemi
operator free on a date, at what times, the price per person and in total, and a link that opens the operator's
own booking page with the date and people preselected. Read only. The traveller pays the operator on the
operator's own page.

## Proof it works
A table here: operator, system, date asked, what came back, seconds. Then the same call on the live site.

## Result
(in progress)
