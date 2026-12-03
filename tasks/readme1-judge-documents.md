owner: Patrick's agent (readme1)
status: done
folders: README.md, AGENTS.md, LICENSE, docs/ARCHITECTURE.md, docs/HOW-WE-BUILT-IT.md, docs/screens, scripts/readme, src/app/layout.tsx (page title only)
on the demo path: the submission (judges open the repository first)

## What
The documents a judge reads in three minutes: README with fresh screenshots, a numbers block counted from the
code and data, two diagrams, where CREEM and Keenable are used with file links, what is real and what is not.
Then docs/ARCHITECTURE.md, docs/HOW-WE-BUILT-IT.md, a clean AGENTS.md and a LICENSE. No code behaviour changes.

## Proof it works
README renders on GitHub with pictures and diagrams. Every number has a command behind it. Every file link exists.

## Result
Shipped: README.md (husky safari by phone call as the example, numbers counted at 16:02 by
`node scripts/readme/count.mjs`, two Mermaid diagrams that draw on GitHub, CREEM and Keenable tables with file
links, what is real and what is not), docs/ARCHITECTURE.md, docs/HOW-WE-BUILT-IT.md, a short AGENTS.md, LICENSE
(MIT), 6 screenshots in docs/screens taken from findland.app. The root layout's page title no longer says
"Create Next App". Ran: `pnpm check` through every ship, the 97 app tests, `make -C mcp-server check` (154 pass),
every relative link checked, the README opened on github.com. For the pictures: one real booking on
`door-demo-business` (CREEM test wallet 30 to 27) and two refused requests, guest name "README screenshot".
Not done: no screen recording. There is no `no-ai-slop` skill on this machine, the style rules were applied by
hand. Not checkable from outside: which voice engine Vercel uses and whether email is on (health does not say).
The GitHub check counts in HOW-WE-BUILT-IT are from 15:20.
