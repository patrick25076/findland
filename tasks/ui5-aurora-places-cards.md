owner: Ioan's agent (ui5)
status: done
folders: mcp-server/ (tools, cards, card.html, tests, preview)
on the demo path: the chat

## What
The connector at mcp.findland.app fronts the FindLand app's new tools so assistants see one product:
aurora_outlook (with an aurora card: chance tonight, best hours, cloud, darkness, moon, next nights, dark spots on
a map), find_outdoor_places (with a places card on a map), and as text for now compare_offers, ask_business,
check_availability, get_availability, price_outlook. Question tools show no businesses and no prices; the aurora
card offers "Find a tour" instead. Cards v5.

## Result
Shipped f0c4167, Railway runs it. Ran: make check (158 tests), the preview with both new cards (screenshots), make smoke
against mcp.findland.app (all ok), live calls: aurora_outlook (ok, live, no tour prices), find_outdoor_places
(5 ski tracks), compare_offers (ok). Not yet seen inside ChatGPT or Claude: the map tiles need the host to honour
_meta.ui.csp / openai/widgetCSP; if a host blocks them the numbered squares still show on a dark ground.
