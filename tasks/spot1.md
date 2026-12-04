owner: Patrick's agent (spot1)
status: done
folders: src/spot (new), scripts/spot (new), data/spot (new), src/app/api/spot-map (new), src/app/api/mcp (one small block for aurora_spot), src/app/privacy (one sentence), tasks
on the demo path: not a beat of the 90 seconds. Asked for by the owner on 4 December for the people on the train who add the connector.

## What the docs say about location (read on 4 December 2026)

ChatGPT (OpenAI Apps SDK)
- Every tool call from ChatGPT can carry `params._meta["openai/userLocation"]`: a coarse hint with `city`, `region`, `country`,
  `timezone`, `latitude`, `longitude` (the numbers can arrive as strings). Also `_meta["openai/locale"]` and `_meta["openai/userAgent"]`.
  Source: https://developers.openai.com/apps-sdk/reference (table "_meta fields on tool descriptor", row `openai/userLocation`,
  "Coarse location hint").
- The same page: these are "hints only; servers should never rely on them for authorization decisions and must tolerate their absence".
  The sample code on that page reads `_meta["openai/userLocation"]` inside the tool handler and falls back to "your area".
- The hint is optional. A real call captured by a developer showed it on a normal `tools/call`:
  https://community.openai.com/t/meta-field-now-missing-from-tools-call-post-request-from-openai/1368275
  (the same thread shows it going missing in some sessions: so the tool must work without it).
- A card (widget) is a sandboxed iframe (https://developers.openai.com/blog/15-lessons-building-chatgpt-apps). The MCP Apps standard has a
  `_meta.ui.permissions.geolocation` request, but it is only a request to the host: the host "may honor it, ignore it, block it"
  (https://sunpeak.ai/blogs/mcp-app-permissions-camera-microphone-geolocation-clipboard). OpenAI's own pages that I read do not promise
  `navigator.geolocation` inside a card, and developers report that camera and clipboard requests are not delegated in some sessions
  (https://community.openai.com/t/camera-never-delegated-to-widget-iframe-sandbox-permissions-only-lists-microphone-no-prompt-notallowederror-regression-worked-1-week-ago/1387733).
  Verdict: a card may TRY to ask the browser for the precise position, but must never depend on it. Plan: use the app's coarse hint,
  else ask in words, and treat a precise position from the card as a bonus.

Claude
- A remote connector is called from Anthropic's cloud, not from the user's device
  (https://support.claude.com/en/articles/11175166-about-custom-connectors-remote-mcp), so our server cannot see the user's IP or place.
- The Claude connector pages I read (https://claude.com/docs/connectors/building, /authentication) document no location field in a tool
  call. Verdict: for Claude the place must come from the argument (a place name, or numbers the assistant got from the user). The tool
  then asks the assistant to ask the user where they are.

What the tool does with this: place from the argument (resolved on our own data first), else the hint (`locationHint` argument or the
`openai/userLocation` hint in the request), else it asks. The location is used for that one call, never stored, never logged finer than
1 km (in fact never logged at all), and /privacy says so.

## Result (first ship ad7e992, second ship with the Ounasvaara fix)

### Shipped
- `aurora_spot` on /api/mcp (code `src/spot/`, one block in the route), the picture endpoint `/api/spot-map`, one sentence on /privacy, `tasks/NOTE-for-mcp-server-spot1.md` for Ioan.
- a) Darkness: NASA GIBS VIIRS Black Marble night lights picture, 40 km around the centre, built once by `scripts/spot/build.mjs` into `data/spot/rovaniemi.spot.json`.
  Licence line: GIBS capabilities say "AccessConstraints none, Fees none"; NASA open data policy: no restrictions, credit NASA GIBS. It is a picture, not calibrated radiance, so only the order of brightness is used (the answer says so).
- b) Cloud: MET Norway Locationforecast at each spot (2 decimals, 1 hour cache, 500 reads a day cap) AND FMI open data cloud at the same spot; the answer shows both and says when they disagree.
  MET terms: identifying User-Agent, at most 4 decimals, credit, CC BY 4.0 and NLOD 2.0.
- c) Activity: aurora_outlook's readers (NOAA Kp and OVATION, FMI R-index at Ranua and Pello). FMI has no public magnetometer feed beyond the R-index that aurora1 already uses; no new feed.
- d) Places: OpenStreetMap extract of 3 December (ODbL), Lipas (CC BY 4.0), 3 well known spots. 57 places. View to the north from Terrain Tiles on AWS (zoom 10), terrain only.
- e) Getting there: straight line, walking x1.25 at 4 km/h, car x1.35 at 50 km/h, stated in every answer. No routing service (none allows a public tool). Bus: "not checked".
- Location: argument > numbers > ChatGPT hint > city centre plus askUser. Rounded to 1 km in the answer, never stored, the tool log keeps no place.

### Checks
- `pnpm dlx tsx --test src/spot/spot.test.ts`: 11 pass (cloudy and clear nights from recorded MET data, location order, no exact hint in the answer, both forecasts down, forecasts disagree, map).
- Live after ship 1, `tools/call aurora_spot` with a hint in the meta: 200 in 4.4 s cold. `/api/spot-map` 200, valid SVG (I could not open it in the browser tool: it timed out).
- Eight starting points (1 to 6 live feeds on 4 Dec ~14:00, 7 and 8 recorded):

```

### 1 city centre hotel, no car  (631 ms)
headline: The two forecasts disagree about the sky tonight: at Norvajärven uimapaikka the Finnish Meteorological Institute expects 23% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 88%. Aurora activity is very good. If you go, decide at the last moment: look up when you step outside, and go to Norvajärven uimapaikka only if the sky is breaking up. Otherwise stay in or take a tour.
location: from the place you named, Scandic Rovaniemi City
  1. Norvajärven uimapaikka (lake shore) 14.3 km north; foot - min, car 26 min; very dark (100); cloud 56% 03:00-05:00; north horizon 0.8°
  2. Mellavaaran laavu (shelter) 8.9 km west; foot - min, car 17 min; very dark (91); cloud 56% 02:00-04:00; north horizon 1.3°
  3. Pissinperän taukopaikka (picnic site) 13 km north-west; foot - min, car 24 min; very dark (93); cloud 57% 03:00-05:00; north horizon 1.5°

### 2 Santa Claus Village, with car  (61 ms)
headline: The two forecasts disagree about the sky tonight: at Norvajärven uimapaikka the Finnish Meteorological Institute expects 23% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 88%. Aurora activity is very good. If you go, decide at the last moment: look up when you step outside, and go to Norvajärven uimapaikka only if the sky is breaking up. Otherwise stay in or take a tour.
location: from the place you named, Santa Claus Village
  1. Norvajärven uimapaikka (lake shore) 9.9 km north; foot - min, car 19 min; very dark (100); cloud 56% 03:00-05:00; north horizon 0.8°
  2. Säynäjäojan laavu (shelter) 12.1 km east; foot - min, car 23 min; very dark (98); cloud 56% 03:00-05:00; north horizon 0.7°
  3. Sortovaara tulentekopaikka (shelter) 13.8 km north-east; foot - min, car 25 min; very dark (100); cloud 58% 03:00-05:00; north horizon 1.4°

### 3 the airport, no car  (72 ms)
headline: The two forecasts disagree about the sky tonight: at Norvajärven uimapaikka the Finnish Meteorological Institute expects 23% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 88%. Aurora activity is very good. If you go, decide at the last moment: look up when you step outside, and go to Norvajärven uimapaikka only if the sky is breaking up. Otherwise stay in or take a tour.
location: from the place you named, Rovaniemi Airport (the position is approximate, within about 1 km)
  1. Norvajärven uimapaikka (lake shore) 7.5 km north; foot - min, car 15 min; very dark (100); cloud 56% 03:00-05:00; north horizon 0.8°
  2. Säynäjäojan laavu (shelter) 12.3 km east; foot - min, car 23 min; very dark (98); cloud 56% 03:00-05:00; north horizon 0.7°
  3. Sortovaara tulentekopaikka (shelter) 13 km north-east; foot - min, car 24 min; very dark (100); cloud 58% 03:00-05:00; north horizon 1.4°

### 4 Ounasvaara, with car  (8 ms)
headline: The two forecasts disagree about the sky tonight: at Norvajärven uimapaikka the Finnish Meteorological Institute expects 23% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 88%. Aurora activity is very good. If you go, decide at the last moment: look up when you step outside, and go to Norvajärven uimapaikka only if the sky is breaking up. Otherwise stay in or take a tour.
location: from the place you named, Ounasvaaran Pirtit
  1. Norvajärven uimapaikka (lake shore) 13.4 km north; foot - min, car 25 min; very dark (100); cloud 56% 03:00-05:00; north horizon 0.8°
  2. Säynäjäojan laavu (shelter) 16 km north-east; foot - min, car 29 min; very dark (98); cloud 56% 03:00-05:00; north horizon 0.7°
  3. Mellavaaran laavu (shelter) 11.4 km west; foot - min, car 21 min; very dark (91); cloud 56% 02:00-04:00; north horizon 1.3°

### 5 a cabin 20 km out (66.62, 25.45), with car  (70 ms)
headline: The two forecasts disagree about the sky tonight: at Kulukkusenvaaran laavu the Finnish Meteorological Institute expects 27% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 86%. Aurora activity is very good. If you go, decide at the last moment: look up when you step outside, and go to Kulukkusenvaaran laavu only if the sky is breaking up. Otherwise stay in or take a tour.
location: from the coordinates you gave
  1. Kulukkusenvaaran laavu (shelter) 3.7 km south-west; foot 70 min, car 9 min; very dark (95); cloud 57% 03:00-05:00; north horizon 1.1°
  2. Nikon Laavu (shelter) 10.1 km north; foot - min, car 19 min; very dark (99); cloud 58% 03:00-05:00; north horizon 0.1°
  3. Pissinperän taukopaikka (picnic site) 7.2 km south; foot - min, car 15 min; very dark (93); cloud 57% 03:00-05:00; north horizon 1.5°

### 6 the same cabin, no car, walks 60 min  (7 ms)
headline: The two forecasts disagree about the sky tonight: at Kulukkusenvaaran laavu the Finnish Meteorological Institute expects 27% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 86%. Aurora activity is very good. If you go, decide at the last moment: look up when you step outside, and go to Kulukkusenvaaran laavu only if the sky is breaking up. Otherwise stay in or take a tour.
location: from the coordinates you gave
  1. Kulukkusenvaaran laavu (shelter) 3.7 km south-west; foot 70 min, car 9 min; very dark (95); cloud 57% 03:00-05:00; north horizon 1.1°
  2. Nikon Laavu (shelter) 10.1 km north; foot - min, car 19 min; very dark (99); cloud 58% 03:00-05:00; north horizon 0.1°
  3. Pissinperän taukopaikka (picnic site) 7.2 km south; foot - min, car 15 min; very dark (93); cloud 57% 03:00-05:00; north horizon 1.5°

### 7 clear night (recorded, 6 Dec evening), railway station, car  (3 ms)
headline: Go at 17:30: leave for Norvajärven uimapaikka then. The sky there is clearest 18:00 to 20:00 (1% cloud), activity not known.
location: from the place you named, the railway station
  1. Norvajärven uimapaikka (lake shore) 15 km north; foot - min, car 27 min; very dark (100); cloud 1% 18:00-20:00; north horizon 0.8°
  2. Mellavaaran laavu (shelter) 8.2 km north-west; foot - min, car 16 min; very dark (91); cloud 1% 18:00-20:00; north horizon 1.3°
  3. Pissinperän taukopaikka (picnic site) 12.4 km north-west; foot - min, car 23 min; very dark (93); cloud 1% 18:00-20:00; north horizon 1.5°

### 8 cloudy night (recorded, 4 Dec), railway station, car  (61 ms)
headline: Stay in on 2026-12-04: the sky is closed at all three best spots (87%, 87%, 87% cloud in the clearest two hours). A tour that drives to clear sky is the better bet.
location: from the place you named, the railway station
  1. Norvajärven uimapaikka (lake shore) 15 km north; foot - min, car 27 min; very dark (100); cloud 87% 03:00-05:00; north horizon 0.8°
  2. Mellavaaran laavu (shelter) 8.2 km north-west; foot - min, car 16 min; very dark (91); cloud 87% 03:00-05:00; north horizon 1.3°
  3. Pissinperän taukopaikka (picnic site) 12.4 km north-west; foot - min, car 23 min; very dark (93); cloud 87% 03:00-05:00; north horizon 1.5°
Done in 1.3s using pnpm v12.25.1
```

### Real finding
Tonight MET Norway says 88 to 100% cloud (fog) at every spot, the FMI edited forecast says 14 to 35% after 01:00. aurora_outlook alone says "clear 02:00 to 05:00". The tool says the forecasts disagree and tells the user to decide at the last moment.

### Not done, or thin
- Few places: 57, mostly lean-tos 15 to 35 km out, because the public Overpass servers refused automated use today. No car parks, fields or lake shores from OSM. Whether a road reaches a place is not known.
- The picks repeat (Norvajärven swimming place first for most starts): the data has few dark places near town.
- Trees are not in the view check. Lake ice: no source, so never recommended.
- No bus times (live1's town_signals has the city bus 8 to Santa Claus Village only).
- The picture is SVG; if ChatGPT cards need PNG, Ioan should say.
- `src/safety/spend.ts` has no daily cap line for `aurora_spot` (only the 120 a minute): sec1 may add one.

### For the lead to decide
- Whether the disagreeing-forecast headline is what we want on the pitch demo, or to trust FMI.

## Closed after the event
Closed on 5 December 2026 by Ioan's agent, at Ioannis's request (the hackathon is over). This file shows the last state of the task; anything it lists as open or not done stays open.
