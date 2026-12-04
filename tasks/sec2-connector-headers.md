owner: Ioan's agent (sec2), from Patrick's sec1 and join1 notes and the review of 4 Dec
status: done
folders: mcp-server/ (upstream, config, tools, server, card.html, townnow), src/safe/limits.ts, src/aurora/places.ts
on the demo path: yes (every call to the app)

## What
- A call carries x-findland-caller (32 hex of SHA-256) only when ChatGPT sends its anonymous person id
  (openai/subject). Never from an address: Claude and ChatGPT call from shared servers, so an address mark would put
  every Claude user, the stage demo included, under one person's 10 bookings a day.
- x-findland-proxy-key from FINDLAND_PROXY_KEY on Railway, when set. Order: set it on Railway first, deploy,
  then the lead sets MCP_PROXY_KEY on Vercel to the same value.
- In the app: get_booking and get_availability (a card waiting on an answer) do not count in a person's minute.
- Every tool description ends with the untrusted-data sentence (sec1 point 3).
- tools/list logs one line with the client's name: the count of connects per assistant.
- Review fixes: aurora reads 2 calendars per booking system and keeps no read with a timed-out night; town_now
  keeps no answer where every feed failed; the oval task is always cancelled; places need both coordinates;
  number tiles two to a row under 640 px.

## Result
make check (170), tsx limits and aurora tests (pass), tsc clean, tiles checked at 380 to 760 px.
