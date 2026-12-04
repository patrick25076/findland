owner: Ioan's agent (sync7)
status: done
folders: mcp-server/ (townnow.py, card.html, cards.py, tests), README.md
on the demo path: Rovaniemi right now (one tap)

## What
Video on our side, legally: Fintraffic's camera at Santa Claus Village keeps a picture every 10 minutes for 24 hours
(CC BY 4.0, /api/weathercam/v1/stations/C14568/history). town_now sends the last 3 hours (18 pictures); the card plays
them like a video, two pictures crossfading, each once it has arrived, loaded only on a tap. The newest picture
refreshes itself every minute while the card is open. The camera box has three views: Now, Last 3 h, Live (the
city's own YouTube player). Re-streaming someone else's video was ruled out (their copyright, YouTube's terms).
Cards v13.

## Result
make check (183). Played with today's real pictures (10:02 to 12:52): 10 different frames shown in 20 seconds.
