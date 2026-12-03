This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Data sources

- Places on the town map: © OpenStreetMap contributors, Open Database License (ODbL) 1.0,
  https://www.openstreetmap.org/copyright. Fetched once through the Overpass API on 3 December 2026 and saved
  in `data/osm/rovaniemi-osm-2026-12-03.json` (633 named places in Rovaniemi). `pnpm town:osm rovaniemi` turns
  the business-like ones into information-only doors. Every fact links to its OpenStreetMap element.
- The 82 richer doors in `data/towns/rovaniemi.json`: read from each business's own website with Keenable
  search and page fetch. Every fact links to the page it was read from.
- Positions of doors that are not matched to an OpenStreetMap place: Nominatim search, data © OpenStreetMap
  contributors, ODbL 1.0.
- Map background on /live: OpenFreeMap tiles, © OpenMapTiles, data © OpenStreetMap contributors.
- "Registered company since YEAR, status active" on a business card: the Finnish Patent and Registration Office
  (PRH) open data, YTJ company API v3, https://avoindata.prh.fi/opendata-ytj-api/v3, Creative Commons Attribution
  4.0 (CC BY 4.0). Looked up only by a business ID (Y-tunnus) that the business prints on its own site, never by
  name search. Each line links to the company's entry at https://tietopalvelu.ytj.fi. 11 of the 82 Rovaniemi
  doors have it (3 December 2026); rerun with `pnpm dlx tsx --env-file-if-exists=.env.local scripts/town/registered.ts rovaniemi`.

The "Tonight in Rovaniemi" strip (`/live`, `/chat`, JSON at `/api/tonight`) reads four open sources. No keys.
Each line on screen names its source and the time it was fetched. Each source is cached for 10 minutes.
When a source fails, its line is left out.

| What | Source | Licence |
|---|---|---|
| Train arrivals at Rovaniemi (station ROI) | [Digitraffic rail API](https://www.digitraffic.fi/en/railway-traffic/), Fintraffic | CC BY 4.0 |
| Cloud cover and temperature tonight | [Finnish Meteorological Institute open data](https://en.ilmatieteenlaitos.fi/open-data), Harmonie forecast | CC BY 4.0 |
| Northern lights right now (R-index, nearest station) | Finnish Meteorological Institute, [R-index file](https://space.fmi.fi/MIRACLE/RWC/data/r_index_latest_fi.json) | CC BY 4.0 |
| Northern lights forecast (planetary Kp) | [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/) | US public data |

Switch a source off with the env flag `TONIGHT_OFF` (for example `TONIGHT_OFF=trains,kp`; names: `trains`,
`sky`, `kp`, `rindex`) or for one request with `/api/tonight?off=trains`. `TONIGHT_FAKE=1` shows a fixed
sample, marked "sample", for work without a network.
