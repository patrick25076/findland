owner: Ioan's agent (sync6)
status: done
folders: mcp-server/ (townnow.py, tools.py, cards.py, card.html, tests), README.md
on the demo path: aurora card and Rovaniemi right now (one tap each)

## What
- Live video, legally: the owners' own YouTube players (embedding allowed, checked 4 Dec), muted, loaded only on a
  tap, from www.youtube-nocookie.com (declared as the cards' only frame host: ui.csp.frameDomains and
  openai/widgetCSP.frame_domains). Rovaniemi right now: "Watch live", Santa Claus Village by the City of Rovaniemi.
  Aurora card: one map with three views (Aurora, From space, Live sky: Apukka Resort's sky camera). Cards v12.
- README: the views, the live video, the data licences, the NASA GIBS acknowledgement, Kiwi.com's MCP server wording.
- Not done here (the app's code, in the note for Patrick): tips from sites that block automated reading, Nager.Date
  terms, Kiwi.com and booking-calendar permissions, the Digitraffic-User header name.

## Result
make check (182). Preview: both buttons load the right player address; the video itself is checked in ChatGPT and
Claude (a headless test browser cannot play YouTube video).
