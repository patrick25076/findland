owner: Patrick's agent (agent-wire1)
status: doing
folders: src/services, src/contracts, src/owner-channel, src/app, src/doors/card, src/keenable/monitor, browser/boat, next.config.ts, .env.example, DEMO.md
on the demo path: step 2 (how a request reaches the owner), plus the optional browser form visual

## What
Finish what r1 could not, and show the browser form channel. Wire `createRoutedChannel` into the services,
add the owner's form switch (`formOn`), show "Requests reach this business by: ..." on the card and `/live`,
return the chosen way from the MCP tools, and fill the demo form on a boat cloud machine from a server route.
A second demo door `door-demo-form` takes requests only by web form: a booking request opens a boat browser,
`/live` embeds its live view, then shows the before and after screenshots. Hard stop 15:15.

## Proof it works
On https://findland.app: a request to `door-demo-form` shows the browser working on `/live` and ends on the
form's receiving page; a request to `door-demo-business` still goes to the confirm link; the 13 router tests pass.
Three boat fills against the real form, with times.

## Result
(filled when done)
