owner: Ioan's agent (map2)
status: done
folders: src/app/map, src/edition-site/reach.ts, public/edition/map.js, public/edition/story.css (the /map rules only)
on the demo path: findland.app/map

## What
/map shows the real town map, the same map as /live (OpenFreeMap dark), with every business as a pixel square
coloured by how FindLand reaches the owner. Calm: no glow, no blinking. Filter chips, name on hover, numbers
refresh every 15 seconds.

## Result
Shipped 05053dc and the credit-box fix. Ran: tsc, pnpm check through pnpm ship, findland.app/map in headless
Chrome after deploy: the dark OpenFreeMap with 781 squares, the "phone call" chip leaves only the call squares,
no console errors.
