owner: Ioan's agent (ui7)
status: done
folders: mcp-server/ (card.html, cards, tools, townnow.py, server instructions, fixtures, preview, tests)
on the demo path: the chat

## What
Cards v7, fewer words: each card leads with its numbers and one action; sources are one quiet line.
- Aurora: the chance, four numbers, NOAA's live aurora oval as a heat map over Lapland (refreshed every 5 minutes),
  the next nights, three dark spots, "Find a tour for tonight". An Expand button opens the map fullscreen where the
  host offers it (MCP Apps ui/request-display-mode, ChatGPT's requestDisplayMode as a fallback).
- get_there (the app's tool) with a trip card: cheapest and fastest flight with price and Book, direct trains from
  Helsinki, the airport bus.
- Server instructions route each kind of question to one tool, so a card shows only what was asked.

## Result
make check (167 tests); preview screenshots of the aurora heat map, trip, places and now cards; smoke after deploy.
