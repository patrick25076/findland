owner: Patrick's agent (b3)
status: done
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
Part 1 done: `docs/boat/FINDINGS.md` (key works on the $100 plan, cold start 0.8 s, $0.036/h, whole lab cost $0.006, live view and MP4 recording work, all machines deleted, list empty). Part 2 shipped as `browser/boat/driver.ts` (Playwright inside the machine, no model): three fills on boat took 8.8 to 9.1 s each against a copy of our form inside the machine; the three fills on `findland.app` are NOT done because the form (task cu1) is not on main yet, the driver stops there with `needs_human (no_form)`; run `browser/boat/prove.ts` once the form is live. Nothing is wired into the app.
