owner: Ioan's agent (sync4)
status: done
folders: mcp-server/ (rank.py, tools.py, townnow.py, card.html, evals, tests), README.md
on the demo path: yes (find_businesses order; aurora card)

## What
- The app's order is kept, always (tasks/NOTE-for-mcp-server-rank1.md, point 3): rank.py no longer sorts. It still
  leaves out a party over the limit and builds the chips. Second lock (point 1): a `door-demo...` result is dropped
  unless the app marked it `demoBusiness: true` (it does only while stage calls are on or when asked by id).
- Aurora heat map: tested in Claude and ChatGPT at midday, the map was empty. Not a bug: NOAA's grid is "now", and by
  day the oval is on the night side. When NOAA shows under 10% everywhere over Lapland, the card shows tonight's band
  estimated from the Kp forecast, labelled "Tonight at Kp 3.7 · estimate". At night NOAA's own grid is shown.
- Expand in ChatGPT clipped the card sideways: in ChatGPT it now uses window.openai.requestDisplayMode and follows the
  mode ChatGPT grants (openai:set_globals); other hosts keep ui/request-display-mode.
- find_outdoor_places: Claude called it 5 times for "what can I do there" (one per kind). query is now optional and
  the description says one call per question; without query the app returns a mix of kinds on one map.
- FINDLAND_PROXY_KEY removed from Railway (lead's decision: no proxy key tonight).

## Result
make check (180). Daytime aurora card screenshot checked. Live check after the Railway deploy.
