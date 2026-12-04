owner: Ioan's agent (sync10)
status: done
folders: mcp-server/ (card.html, cards.py, contracts.py, tools.py, server.py, discovery.py, main.py, townnow.py, tests), README.md
on the demo path: no (cards and fixes from testing)

## What
- Cards for the five tools that answered as text: check_availability and get_availability ("slots": pick a tour,
  free times as buttons, the group price, Book on their site, the next free days), price_outlook ("price": the price
  now big, a small history line, the first sentence of the advice), compare_offers ("table": the range, the middle
  price, each business with its tour and price), ask_business ("answer": their answer, the quote with its source).
  A test now checks every tool's card is a known kind with its own drawing function. Cards v16.
- A friend's three bugs: (1) a day in plain words ("Friday morning", "tomorrow 6pm", "next Saturday") is read as
  Finnish time; anything else is refused with the format to send. (2) An engine error on a read no longer says
  "booking service said no": it names the field (letters, digits, dots only) and never echoes the engine's text.
  (3) The server card and llms.txt list every tool, the engine's newer ones included; README says 25.
- ChatGPT: YouTube refuses to play in its card frame (error 153), so there the Live view opens the same live video
  on YouTube. The estimated aurora band fades out at its ends (no rectangle when expanded).

## Result
make check (188). The four new cards rendered with live answers from findland.app.

## After the hosts were tested (13:20)
- get_there's description says to use it, not a web search, for getting to Rovaniemi (ChatGPT answered from the web).
- A booking run the engine no longer holds is "not found", not "could not answer".
- Days in plain words are read for searches and checks only. A booking request keeps the exact time the traveller
  chose: a wording like "Friday morning" is refused with the format, so the assistant asks for the time.
- mcp.findland.app/favicon.ico sends hosts to the site's FindLand icon.
