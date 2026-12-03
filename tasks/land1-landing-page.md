owner: Patrick's agent (land1)
status: doing
folders: src/app/page.tsx, src/app/icon.svg (replaces src/app/favicon.ico), src/landing, src/app/owners
on the demo path: the front door. https://findland.app is the address a judge types first (asked by Patrick, 14:10)

## What
The real page at `/` in place of the default "Create Next App" page. One screen: the name and the one line,
a live count from the town file and the store (same count as `/live`), three steps, buttons to `/live` and
`/chat`, the connector address with a copy button, an owner path ("Is this your business? Claim it") to a
search of the town's doors at `/owners` that leads to `/claim/<door>`, and a footer with credits and
"payments are in test mode". Page title, description and a simple icon. The root layout, global CSS,
`/live`, `/chat`, the owner pages, the MCP tools and `mcp-server/` are not touched.

## Proof it works
Screenshots of https://findland.app at 390 and 1440 wide. Every link on the page answers 200. The count
equals the one on `/live`.

## Result
(filled when done)
