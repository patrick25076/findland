owner: Patrick's agent (land1)
status: done
folders: src/app/page.tsx, src/app/icon.svg (replaces src/app/favicon.ico), src/landing, src/app/owners, docs/landing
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
Shipped in a387c32, live on https://findland.app. Screenshots from the live address: `docs/landing/findland-app-1440.png`
and `docs/landing/findland-app-390.png`. All 11 links on the page answer 200, and so do `/owners`, a search,
a claim page and a remove page. The count is the town file plus the store, the same as `/live` (396 and 2 at 14:35).
The Copy button shows "Copied". Nothing is faked. Not pressed on the live store: the Remove button (it uses the
existing `removeListing` action, which switches a door off with no proof of ownership, as the door card already did).
Other pages still have the tab title "Create Next App" where they set none: that is in the root layout, not this task.
