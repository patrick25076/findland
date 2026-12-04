owner: Ioan's agent (sync5)
status: done
folders: mcp-server/ (townnow.py, tools.py, server.py, cards.py, card.html, fixtures.py, tests)
on the demo path: aurora card (one more button); booking runs only through the app's own gate

## What
- Aurora card: a "From space" switch shows last night over Lapland from NASA's VIIRS NOAA-20 Day/Night Band
  (gibs.earthdata.nasa.gov, no key, declared in the card CSP). City lights, moonlit clouds, and the aurora when it was
  out during the pass. Credit "NASA" in the sources line. Cards v11.
- One connector for every app tool: the app's tools the connector does not cover are now all offered, writes
  included (book_for_me, get_booking_run, confirm_booking_run, cancel_booking_run), each with the app's own hints, so
  hosts ask before a write. A write is sent once, never retried. The app's server stays the gate (book_for_me needs
  the team's code; approved list). findland_pass is still never offered.

## Result
make check (181). Preview: the switch loads 8 NASA tiles and the chip reads "Last night from space · NASA".
