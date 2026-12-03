owner: Patrick's agent (b3)
status: doing
folders: browser/boat, docs/boat
on the demo path: optional. A second driver for the form channel, on boat's cloud machines.

## What
We have a boat API key (`BOAT_API_KEY` in `.env.local`; never print it). boat gives full Linux machines for
agents, each with a desktop, Chrome and a built-in computer tool, plus snapshot and fork.
Part 1, learn it (45 minutes at most). Read boat's current docs (boat.dev, its docs site, any llms.txt; save
what you read under `docs/boat/`). Find out by doing, and write down with times and cost:
- does the key work, which plan and limits it has, what a machine costs per hour
- how long a machine takes to start cold, and from a snapshot or fork
- how to drive the browser: the built-in computer tool, a prompt command, or plain Playwright inside it
- how to watch it live (stream address) and get a recording or screenshots as proof
- how to stop machines so nothing keeps billing: stop every machine you start
Write the findings to `docs/boat/FINDINGS.md`: what works, what does not, exact calls.
Part 2, only if part 1 shows a working path in time: `browser/boat/driver.ts` that fills OUR demo form
(`https://findland.app/demo-business`, the only allowed host) with a booking's values on a boat machine and
returns a live view address, before and after screenshots and a recording. Same interface as the local
Playwright driver from task cu1 (read what cu1 shipped first; do not edit its files). The values come from the
booking, never from the model. Stop on any captcha. The message says an AI assistant sent it.
Never point it at a real business's site.

## Proof it works
`docs/boat/FINDINGS.md` with measured start time and cost. If part 2 is done: three form fills on boat with
times, the live view address opening in a browser, and the recording playing. All machines stopped at the end
(show the list is empty).

## Result
