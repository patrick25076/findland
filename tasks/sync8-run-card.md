owner: Ioan's agent (sync8)
status: done
folders: mcp-server/ (card.html, cards.py, contracts.py, tools.py, server.py, upstream.py, tests), README.md
on the demo path: yes (the stage demo is book_for_me on door-demo-husky)

## What
- The booking run card (tasks/NOTE-for-mcp-server-act1.md): book_for_me, get_booking_run, confirm_booking_run and
  cancel_booking_run are drawn with a "run" card. Working: the live browser picture swapped in once a second, the last
  steps, "Watch the browser"; the card follows the run with get_booking_run every 5 s. At the stop: the tour, the
  total (totalOnPage or ourSum), the page's own cancellation words in quotes, the warning box, a countdown, and
  "Yes, book it" / "Stop". The yes is said in the chat as the person's own words ("Yes, book it. Confirm booking run
  run_..."), so the assistant confirms with the team pass; the pass never reaches the card or our logs. Booked: the
  confirmation number or "Booked", "1 credit charged · N left", how to cancel. Handed over, failed, cancelled,
  expired: the reason. Cards v14.
- Instructions: one question, one tool, one card; the team pass or "book on their page" goes to book_for_me.
- x-findland-rotate: a random mark per request when there is no person id (rank1 answer 7).

## Result
make check (184). The card rendered in its three states with the shapes of the note (the example run's pictures
are gone, 404, so the picture box is dark there; a fresh run has them). A real run needs the team pass: run once in
ChatGPT and Claude before the pitch.
