# Report (vid1, 4 Dec 2026)

## Status in one line
Five general-angle videos are rendered, but **silent**: my shell is denied access to `.env.local`, so no OpenAI voice yet. Captions are timed to placeholder speech speed. Voice is one command away (below).

## The five files (1080x1920, h264, 30 fps, no audio track yet)
| File | Length | Size | Still |
|---|---|---|---|
| out/aurora.mp4 | 28.2 s | 2.8 MB | out/aurora.png |
| out/price.mp4 | 30.0 s | 3.0 MB | out/price.png |
| out/rooms.mp4 | 28.1 s | 2.6 MB | out/rooms.png |
| out/book.mp4 | 28.6 s | 2.8 MB | out/book.png |
| out/tips.mp4 | 31.8 s | 2.9 MB | out/tips.png |

Posts and hashtags: `out/POST.md`. Plan and the angle change: `PLAN.md`.
Daily dated versions exist as JSON (`data/aurora-daily.json`, `data/price-daily.json`) and are not rendered in this pass except the earlier test renders.

## Facts used (all read 4 Dec 2026 from https://findland.app/api/mcp, Finnish time = UTC+2)
- Kp 4.7, Rovaniemi needs 1.5, best hours 01:00 to 04:00 (aurora_outlook; NOAA SWPC, read 14:12). Cloud at the best spot 03:00 to 05:00: FMI 23 %, MET Norway 87 % (aurora_spot, read 14:43). Norvajärven uimapaikka, 14 km north, 26 min by car (Lipas CC BY 4.0, NASA night lights).
- Bearhill Husky "Call of the Wild": 210 (14 Jan 2025), 229 (14 May 2025), 249 (1 Jun 2026, still 249 on 4 Dec 2026). 8 readings, the operator's own page (price_outlook).
- 46 tours, 203 prices, 11 went up, 3 went down (scripts/prices/finding.mjs run today, same as tasks/price1.md).
- Bearhill Husky, Sat 5 Dec, 2 people, read 15:05: Call of the Wild 09:00 and 11:30 sold out; Happy Trail 12:00 sold out, 13:30 1 left; Running with the Pack 10:30 and 12:00 sold out. Next free: Happy Trail 8 Dec, Call of the Wild 9 Dec, Running with the Pack 18 Dec (check_availability).
- Run on our demo farm (run_da626aec0c36d99e2b30df89957cc49a): 10 s to the tour, 18 s to the stop, 22 s to the confirmation (api/act/state).
- Tips (local_tips, 13,844 indexed): bus 8, 8 pages, newest 30 Nov; Santa meeting free and photo 35 €, 6 pages, newest 13 Nov; airport taxi about 35 to 40 €, 5 pages, newest 25 Oct.
- Pictures: our own drawings, NASA night lights (public domain), our masked demo farm pictures, and two home page Wikimedia photos with credit on screen (Ximonic, KotaiB, both CC BY-SA 4.0).

## Dropped
"8 of 9 husky tours full" could not be reproduced today, so it is not used. "No husky tour got cheaper" is not used: Born to Run fell from 196 to 169.

## What is weak
1. **No voice.** The biggest gap. Timings are estimates, so captions will shift once real speech replaces them.
2. **I did not watch every frame of every video.** I checked contact sheets of 4 to 6 frames per video, not frame by frame.
3. Demo run pictures are wide screenshots, so the form text is small on a phone. The big STOP, the clock and the demo label carry the message.
4. Scene changes are every 4 to 8 seconds; inside scenes things move every 1 to 2 seconds, but this is slower than "cut every 2 to 3 seconds".
5. No music, no sound effects.
6. Single operator for sold out; the others cannot be read live. The video says "one big husky operator".
7. The OpenAI speech model used (gpt-4o-mini-tts) is deprecated and shuts down 6 Jan 2027. It works until then.
8. TikTok may want a label for an AI voice. The last frame says "Voice: AI generated".

## With one more hour
Real voice and re-timed captions; a weather camera picture (Digitraffic CC BY 4.0) behind the aurora question; tap sounds; split the long scenes; watch every frame at 100 %.

## Voice, the one step I could not do
Run once yourself (this reads the key without me seeing it):
`! cd ~/work/findland-video && for v in aurora price rooms book tips; do node --env-file=<path to .env.local> scripts/make.mjs data/$v.json; done`
It makes one voice file per scene in `public/voice/<id>/` (kept, made once), gets word times, and re-renders. Voice: `marin`, falls back to `coral`.

## New video from new JSON
`node --env-file=<path to .env.local> scripts/make.mjs data/<name>.json` (add `--no-voice` for a silent draft). Daily data: `bash scripts/fetch-aurora.sh` is not written; refresh `data/raw/*.json` with `scripts/mcp.sh aurora_outlook ...` and `aurora_spot ...`, then `python3 scripts/mk-aurora-general.py`.

## Cost
OpenAI: about 1,500 characters of speech and 5 short word-timing calls per video, a few cents for all five. Remotion: free under 3 people, local render about 40 seconds per video. Nothing was committed or changed in the repository.
