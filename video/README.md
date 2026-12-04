# FindLand videos

Six short videos made with code: five 9:16 social videos (about 30 seconds each) and a 20 second demo of a cloud browser booking for you (16:9 for a projector and 9:16). They live in [`out/`](out). The posts and hashtags are in [`out/POST.md`](out/POST.md).

This folder is its own project. It is not part of the site: it has its own `package.json` and lockfile, and the app's TypeScript, lint and Vercel upload skip it.

`out/screen-motion.mp4` (and `-vertical`) is the real screen recording of a booking run on GetYourGuide (4 December 2026, `out/screen-real.mp4`), rebuilt as clean held shots with a camera push, a drawn cursor and step labels. Only fully loaded frames of the real recording are used (`scripts/stills-real.sh`), and the page itself is never changed. Render: `pnpm exec remotion render src/index.ts Screen out/screen-motion.mp4`.

## Make a video

```
cd video
pnpm install
node --env-file=../.env.local scripts/make.mjs data/aurora.json
```

That writes the voice (OpenAI text to speech, once per scene, kept in `public/voice/`), times the captions to it, and renders `out/aurora.mp4` and `out/aurora.png`. A new video is a new JSON file in `data/` and the same command. Add `--no-voice` for a silent draft. The demo is `pnpm exec remotion render src/index.ts Demo20 out/demo20.mp4` (and `Demo20V` for 9:16).

Today's numbers come from the live connector. Refresh them with `scripts/mcp.sh <tool> '<json>'`, then run `python3 scripts/mk-aurora-general.py` or `python3 scripts/mk-general.py`. `scripts/getgyg.mjs` saves a booking run's masked pictures to `private/gyg/`, which is not committed.

## What is in it

- `src/`: the Remotion templates (question, chat card, price line, map, sold out grid, demo run) and the shared look from the brand guide.
- `data/`: one JSON per video. `PLAN.md` and `REPORT.md`: the plan, the facts with sources and what is weak.
- The demo pictures in `public/gyg/` are masked pictures of a real run kept by our booking agent. No card digit, email or phone is in them.

## Credits

- [Remotion](https://www.remotion.dev) renders the video (free licence for teams of up to 3).
- OpenAI text to speech (`gpt-4o-mini-tts`) for the voice, and `whisper-1` for word times. The voice is AI generated and every video says so.
- NASA GIBS, VIIRS Black Marble night lights (public domain, credit NASA GIBS and the VIIRS Black Marble team), drawn as the dark spot map.
- Photos from Wikimedia Commons, credit shown on screen: northern lights over Inari by Ximonic (Simo Räsänen), CC BY-SA 4.0; dog sled at Saariselkä by KotaiB, CC BY-SA 4.0. Full list in `public/photos/credits.json`.
- Data: NOAA SWPC, Finnish Meteorological Institute (CC BY 4.0), MET Norway (CC BY 4.0 and NLOD 2.0), Lipas (CC BY 4.0), OpenStreetMap (ODbL), operators' own pages and booking calendars read by the FindLand connector.
- Fonts: Bricolage Grotesque, Geist, Newsreader (open licences, see `public/fonts/Font-Licenses.txt`).
