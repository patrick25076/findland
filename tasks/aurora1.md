owner: Patrick's agent (aurora1)
status: done
folders: src/aurora (new), src/app/aurora (new), src/app/api/mcp (one small block for aurora_outlook), tasks
on the demo path: not a beat of the 90 seconds. Asked for by the owner on 4 December for the people on the train who add the connector.

## What
A new read-only tool `aurora_outlook(place, nights)` on /api/mcp and a page /aurora. For each of the next nights: the chance in plain
words with the number behind it, the best hours, cloud in those hours, how dark it is (sun and moon), one honest sentence of advice.
Then the aurora tours from our own data and three free dark spots from the outdoor data. Every number has its source and read time.

## Proof it works
`pnpm dlx tsx --test src/aurora/aurora.test.ts` passes on recorded fixtures. https://findland.app/aurora loads.
`aurora_outlook` answers on https://findland.app/api/mcp.

## Result

### Shipped
1. `ece8df3` the tool `aurora_outlook` on /api/mcp: Kp against the threshold for the place, cloud, darkness, advice per night,
   what is happening now, the season table, sources and a `missing` list.
2. `7a8c3d4` tours and dark spots in the answer, the page /aurora, `tasks/NOTE-for-mcp-server-aurora1.md` for Ioan.

### What the answer rests on (each read on 4 December 2026)
- Kp for the next 3 days: NOAA SWPC `noaa-planetary-k-index-forecast.json`. Later nights: NOAA 27 day outlook, one number per day, marked rough.
- Right now: NOAA OVATION model (the cell over the place and the best cell to the north) and FMI R-index at the two nearest
  magnetometers (Ranua 73 km, Pello 85 km) with FMI's own two limits per station. FMI has no public forecast feed for magnetic
  activity, only this reading of the present. The answer says so.
- Cloud: FMI open data WFS, the edited forecast for Scandinavia, hourly, 5 days. If it fails: Open-Meteo, and the answer says FMI was missing.
- The threshold: NOAA's rule (band edge at 66 degrees magnetic latitude at Kp 0, 2 degrees south per Kp step) with the magnetic
  latitude of the FMI stations from Kauristie and others 2016. Rovaniemi is at about 63 degrees, so Kp 1.5 puts the band overhead.
  The answer says the Kp 5 rule is for the south.
- Sun and moon: computed in `src/aurora/astro.ts`. Checked against known values: new moon 9 December, full moon 24 December 2026.
- Season: FMI's share of dark and clear nights with aurora (25 % Oulu and Kuusamo, 50 % Sodankylä and the ski resorts, 75 % Kilpisjärvi).

### Checks run
- `pnpm dlx tsx --test src/aurora/aurora.test.ts`: 13 pass, 0 fail (parsers on recorded feeds, three nights, rough nights, solid cloud,
  clear sky, each source down in turn, Open-Meteo fallback, midsummer, season, tours and spots).
- `pnpm check` green inside each ship.
- The tool against the live feeds, locally: all five feeds answered in under 400 ms each.
- Live after the first deploy: `tools/call aurora_outlook` on https://findland.app/api/mcp answered with tonight's line
  ("Clear from 02:00 to 05:00 and activity is high. Go north of the city lights.").
- /aurora opened locally in the browser and a full page screenshot looked at.
- Live after the second deploy: https://findland.app/aurora answers 200 with tonight's line, the tours and the dark spots.
  `aurora_outlook` on https://findland.app/api/mcp returns `tours.count` 140, three dark spots (first: Olkkajärven laavu) and `missing: []`.

### Not done, or thin
- FMI does not publish a number of aurora nights for each month, and none for Rovaniemi itself. I looked at its English and Finnish
  aurora pages. The season table is FMI's share times the nights that get dark (computed), as a range of 25 to 50 %, and it says so.
- "Tours that run that night": our data has no departure dates. The answer lists the tours with price and link and says plainly
  that it does not know the nights. book1's live availability could fill this in.
- No cited cloud statistics per month, so "when should I come" does not count the weather beyond FMI's own sentence about March.
- The dark spots are all about 18 km out and need a car. The register does not say if the road is ploughed. The answer says so.
- The site's background switch (bottom left on every page) overlaps the first card on /aurora on wide screens. It is in the shared
  shell, not mine to change.

### For the lead to decide
- Open-Meteo's free tier is for non-commercial use. It is only the fallback when FMI fails. Keep it, or drop the fallback?
- A link to /aurora in the site menu or on the landing page (shared shell, not my folder).
- No new environment variable is needed. `AURORA_FAKE=1` is a local switch that answers from the recorded files.
