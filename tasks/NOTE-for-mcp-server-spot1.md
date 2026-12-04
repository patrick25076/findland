New read-only tool on https://findland.app/api/mcp: `aurora_spot`. "Where do I go right now to see the northern lights."
Please expose it on mcp.findland.app and draw a card. Code: `src/spot/`. Tests: `pnpm dlx tsx --test src/spot/spot.test.ts`.

## 1. The location hint (most important)
ChatGPT puts a coarse hint in the tool call: `params._meta["openai/userLocation"]` = `{ city, region, country, timezone, latitude, longitude }`
(numbers may be strings). Source: https://developers.openai.com/apps-sdk/reference. It can be missing. Claude sends nothing of the kind.
What to do in your server: when `params._meta["openai/userLocation"]` exists, pass ONLY that object on as the argument `locationHint`
`{ latitude, longitude, city }` (nothing else of the meta: not `openai/subject`, not `openai/session`, not `userAgent`).
Do not log it. If you forward the whole JSON-RPC `_meta` to /api/mcp instead, that works too: the Next route reads `mcpReq._meta` and
takes only `openai/userLocation` from it. Never invent a location. Order the tool uses: `near` (the name the user said) > `lat`+`lng` >
`locationHint` > city centre with `askUser` set.

## 2. Arguments
`aurora_spot({ near?: string, lat?, lng?, hasCar?: boolean, onFoot?: minutes, when?: "now" | "YYYY-MM-DD", locationHint? })`
`near`: a hotel from OpenStreetMap, "Santa Claus Village", "the railway station", "the airport", "Ounasvaara", "city centre".
Annotations: readOnlyHint, openWorldHint. About 0.3 s warm, 4 s cold (reads 8 spots from two forecast services).

## 3. Answer shape for the card (structuredContent)
- `headline` (big text), `verdict`: "go now" | "go later" | "stay in" | "uncertain" (uncertain also when MET Norway and FMI disagree: show both numbers, they are in `places[].cloud.byForecast`).
- `locationUsed`: `{ kind: "named"|"numbers"|"app hint"|"assumed", label, howExact (show as a small line), withinKm, privacy }`. `askUser` set means: tell the user to say where they are.
- `places[3]`: `rank, name, kind, lat, lng, distanceKm, directionFromYou, travel{walk?,car,taxi,bus,needsRide,method}, why[] (bullets), bestWindow{from,to,cloudPercent}, darkness{score 0-100,words}, cloud{meanPercent,clearest,byForecast{metNorway,fmi},forecastsDisagree,sources[]}, view, wear, safety, directionsUrl (opens the maps app, no start point so the phone uses its own), geoUri, placeSource`.
- `map`: `you{lat,lng rounded to 1 km unless named}`, `places[{rank,name,lat,lng,cloudPercent,darknessScore}]`, `lineToBest{from,to,minutes,mode,straightKm}`,
  `lightPollution{cellKm:2, cells:40, centre, halfWidthKm:40, rows[40 strings of 40 digits, 0 dark to 9 bright, north row first]}` for the shading,
  `picture`: ready fallback image `https://findland.app/api/spot-map?o=lat,lng&p=lat,lng;lat,lng;lat,lng` (SVG, drawn by us from the grid, no tile server, rings in km, line to place 1). Use it in an `<img>`.
- `tonight`, `howSure`, `tours` (only when stay in or quiet), `missing`, `sources[]` (show them), `notChecked[]`.

## 4. May the card ask for the precise position?
It may try, it must not depend on it. MCP Apps has `_meta.ui.permissions.geolocation` as a request to the host, which "may honor it, ignore it, block it"
(https://sunpeak.ai/blogs/mcp-app-permissions-camera-microphone-geolocation-clipboard); OpenAI's own pages do not promise it and developers report
camera and clipboard requests not being delegated in some sessions. Plan: a button "Use my exact position" that calls `navigator.geolocation` and, if it works,
calls `aurora_spot` again with `lat` and `lng`; if it fails, show a text box "Where are you? (hotel, street)" and call again with `near`.
The tool never stores a position and never logs one (the log line of the call keeps no place).

## 5. One real example (4 December 2026, 14:00, Scandic Rovaniemi City, no car)
headline: "The two forecasts disagree about the sky tonight: at Norvajärven uimapaikka the Finnish Meteorological Institute expects 23% cloud in the clearest hours (03:00 to 05:00), MET Norway expects 88%. Aurora activity is very good. ..."
place 1: Norvajärven uimapaikka, lake shore, 14.3 km north, 26 min by car or taxi, very dark (100), 56% blended cloud 03:00-05:00, north horizon 0.8°.
