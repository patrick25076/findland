owner: Patrick's agent (aurora1)
status: doing
folders: src/aurora (new), src/app/aurora (new), src/app/api/mcp (one small block for aurora_outlook), tasks
on the demo path: not a beat of the 90 seconds. Asked for by the owner on 4 December for the people on the train who add the connector.

## What
A new read-only tool `aurora_outlook(place, nights)` on /api/mcp and a page /aurora. For each of the next nights: the chance in plain
words with the number behind it, the best hours, cloud in those hours, how dark it is (sun and moon), one honest sentence of advice.
Then the aurora tours from our own data and three free dark spots from the outdoor data. Every number has its source and read time.

## Proof it works
`pnpm dlx tsx --test src/aurora/*.test.ts` passes on recorded fixtures. https://findland.app/aurora loads.
`aurora_outlook` answers on https://findland.app/api/mcp.

## Result
(filled after each ship)
