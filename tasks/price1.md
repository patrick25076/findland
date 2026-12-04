owner: Patrick agent price1
status: doing
folders: src/prices, scripts/prices, data/towns/rovaniemi.prices.json, src/app/api/mcp (one tool block in tools.ts, one registration in the route), the business page (one small price line), tasks/price1.md, tasks/NOTE-for-mcp-server-price1.md
on the demo path: the connector answer for "should I book this tour now or wait"

## What
Price history for the main Rovaniemi tours from the operators' own price pages, read through Keenable
Time Machine at monthly steps plus today's page live. A tool `price_outlook` on /api/mcp that states the
price now, a year ago, lowest and highest seen, and one sentence of advice only when 4 or more data points
stand behind it.

## Proof it works
Call price_outlook on https://findland.app/api/mcp for one tour with data and one without, and open a
business page that shows the price line.

## Result
(in progress)
