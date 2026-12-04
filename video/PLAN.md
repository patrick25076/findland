# FindLand videos: plan (vid1, Friday 4 December 2026)

Five vertical videos, 1080 x 1920, 30 fps, 22 to 33 seconds. Remotion project in this folder. One shared look (brand guide: night `#05070c`, ink `#f3f4f1`, aurora `#bdefd9`, glacier `#7fa8ff`, Bricolage 800 for big words, Geist for small, Newsreader for the one calm line). Each video is one JSON file in `data/` plus one voice file. No music (see the end).

All numbers below were read from the live tools on https://findland.app/api/mcp on 4 Dec 2026, 15:04 to 15:12 Finnish time (13:04 to 13:12 UTC). The raw answers are in `data/raw/`.

## What changed from the lead's starting ideas

| Idea | Decision | Why |
|---|---|---|
| a) aurora tonight | Keep, and it got better | The data has a real fight in it: both weather forecasts disagree, 23 % cloud against 87 %. That is the hook |
| b) husky price | Keep | Bearhill "Call of the Wild": 210, 229, 249 euro. Real readings of the operator's own page |
| c) "8 of 9 full" | Replaced by a number I can show today | Today 6 husky departures tomorrow at Bearhill Husky: 5 sold out, 1 with 1 seat. 0 seats for two. Sunday and Monday: no room on all 4 tours. The "8 of 9" from this morning is not reproducible: I will not use it |
| d) booking | Keep, with the honest label | The run is on our own demo farm. The pictures say "demo, not a real company" on screen. I do not say it was ChatGPT: I say "your AI chat" |
| e) three tips | Keep, with three tips that have many sources | Santa meeting is free (6 pages), bus 8 (8 pages), airport taxi (5 pages) |

---

## Video 1: "Should you go out for the northern lights tonight?" (daily format, about 30 s)

**Question:** Is it worth going out tonight in Rovaniemi, and where?

**Hook (0 to 2 s).** On screen, huge: **Kp 4.7** under **needs 1.5**. Voice: "Tonight the aurora is nearly four times what Rovaniemi needs. But the sky might be shut." (4.7 / 1.5 = 3.1 times; I will say "three times". Final line below.)

Final hook voice: "Tonight the northern lights are three times as strong as Rovaniemi needs. But the clouds are a coin flip."

**Beats**
1. 0 to 3 s. Hook. Big "4.7" counts up from 0, small "needs 1.5". Voice as above. Source line: NOAA SWPC Kp forecast, read 4 Dec 14:12.
2. 3 to 9 s. "Best hours: 01:00 to 04:00". A night clock bar 17:00 to 08:00 draws itself, the best hours light up green. Moon "15 % lit, rises 05:46". Voice: "Be outside from one to four in the morning. The moon is a thin crescent, so it will not wash the sky out." Source: aurora_outlook, NOAA, moon computed by us.
3. 9 to 17 s. "Two forecasts. Two answers." Two big bars: **FMI 23 % cloud**, **MET Norway 87 % cloud**, at the best spot, 03:00 to 05:00. The mean 55 % shown small. Voice: "The Finnish Meteorological Institute says 23 percent cloud. MET Norway says 87. Nobody knows yet." Source: FMI open data CC BY 4.0 and MET Norway CC BY 4.0, read 4 Dec 15:43.
4. 17 to 25 s. The map: NASA night lights grid (our 40 x 40 data, drawn in Remotion), city centre glowing, the best spot, **Norvajärven uimapaikka, 14 km north, 26 min by car**, a line draws from the city to it. "Very dark: 100 of 100". Voice: "If you go, go north. Norvajärvi lake shore is very dark and has an open view north. Twenty six minutes by car." Source: NASA GIBS Black Marble (public domain, credit NASA), Lipas (CC BY 4.0), OpenStreetMap.
5. 25 to 30 s. The advice: "Decide at the last moment. Step outside and look up." Voice: "So decide at the last minute. Step outside, look up, and go only if the sky breaks."
6. Last frame (3 s): wordmark, **findland.app**, "Ask it in ChatGPT or Claude: Should I go out for the northern lights tonight?"

**Pictures behind:** our own night-sky look, the NASA night-lights map drawn from data, the aurora photo from the home page (Ximonic, CC BY-SA 4.0, credit shown bottom of beat 2). No wordmark on the photo.
**Why send it:** It answers "tonight" and has a surprise (two official forecasts that disagree). A daily format: new JSON each day, same look.
**Thin:** the forecasts are forecasts. Aurora comes in bursts. We say "decide at the last moment" and never promise a sighting.

## Video 2: "This husky safari cost 210 euro two winters ago. Now 249." (about 28 s)

**Question:** Does waiting for a lower price work in Rovaniemi?

**Hook.** On screen: **210 € then, 249 € now** with an arrow. Voice: "This husky safari cost two hundred and ten euro two winters ago. Now it is two hundred and forty nine."

**Beats**
1. 0 to 3 s. Hook, numbers count up. Small: "Bearhill Husky, Call of the Wild, per adult".
2. 3 to 11 s. The price line draws itself over time: 210 (14 Jan 2025), 229 (14 May 2025), 249 (1 Jun 2026, still 249 on 4 Dec 2026). Dots at each reading (8 readings), the steps light up. Voice: "We read the operator's own price page. January 2025, 210. By May, 229. Since June, 249. That is 39 euro more, 19 percent." Source: bearhillhusky.com/winter-tours/call-of-the-wild, read 4 Dec 2026, earlier copies from Keenable Time Machine.
3. 11 to 19 s. The whole town: "46 tours. 203 prices. 2 years." Then **11 went up. 3 went down.** Two counters. Voice: "We did the same for 46 Rovaniemi tours. Eleven went up at some point. Only three went down." Source: scripts/prices/finding.mjs run 4 Dec 2026 (203 readings, Nov 2024 to 4 Dec 2026).
4. 19 to 25 s. Christmas: "Aurora Hunting: 250 €, Christmas price 300 €. +20 %". Voice: "And the Christmas price is on the page: one northern lights tour goes from 250 to 300 euro." Source: aurorahunting page, read 4 Dec 2026.
5. 25 to 28 s. The honest line: "Only 6 tours go back two winters. Readings are about monthly. This is the past, not a forecast." Voice: "Only six tours go back that far, and this is what happened, not a forecast."
6. Last frame: findland.app, "Ask it in ChatGPT or Claude: Is it cheaper if I wait?"

**Pictures:** our own price line (SVG), husky photo from the home page (KotaiB, CC BY-SA 4.0, a generic dog sled photo, credited, not the operator's) behind beat 1 only.
**Why send it:** a number people argue about ("should I book now?") with a receipt.
**Thin:** one tour has two years of history. Say so. The "11 and 3" is "went up or down at least once between readings". The 2 falling ones in winter 24/25 are not husky: I do not claim husky never fell, except the lead's "no fixed price husky tour got cheaper" which price1.md states: I drop that sentence because Born to Run (a husky tour) did fall 196 to 169, now a "starting from" price.

## Video 3: "Husky safari for two tomorrow? 0 seats." (about 26 s)

**Question:** I am in Rovaniemi this weekend. Who still has room, and when can I go?

**Hook.** On screen: **6 husky departures tomorrow. 0 seats for two.** Voice: "Husky safari tomorrow, for two people. Six departures. Zero seats."

**Beats** (all read live at 15:05 Finnish time, from Bearhill Husky's own Bokun booking system, kept 15 min by the tool)
1. 0 to 3 s. Hook. Six squares appear, they turn red one by one. Small: "Saturday 5 Dec, 2 people, Bearhill Husky".
2. 3 to 11 s. The grid: Call of the Wild 09:00 sold out, 11:30 sold out. Happy Trail 12:00 sold out, 13:30 **1 left**. Running with the Pack 10:30 sold out, 12:00 sold out. Born to Run: nothing on sale. Voice: "Call of the Wild, sold out. Happy Trail, one seat left, you need two. Running with the Pack, sold out." Source: each tour's booking calendar, read 4 Dec 15:05.
3. 11 to 17 s. "Sunday: no room. Monday: no room." Three day columns, all grey. Voice: "Sunday and Monday are the same. No room on any of the four tours."
4. 17 to 24 s. "Next free for 2": Happy Trail 8 Dec, Call of the Wild 9 Dec, Running with the Pack 18 Dec. Born to Run: none this month. A calendar draws with green dots. Voice: "The next free day is Tuesday the eighth for Happy Trail. Call of the Wild, the ninth. Running with the Pack, the eighteenth."
5. 24 to 26 s. "Seats are not held and can sell. Book on the operator's own page." Voice: "Seats are not held, so book on their own page."
6. Last frame: findland.app, "Ask it in ChatGPT or Claude: Who has room for 2 husky this weekend?"

**Pictures:** our own grid and calendar drawn from data. No operator photos. The operator's name is text only, with the source (not a logo).
**Why send it:** it is urgent, shareable to "the friend we travel with", and it saves them a wasted evening.
**Thin:** one operator only (the others cannot be read live: Baba Husky shows nothing on sale tomorrow and does not say if sold out; Pure Lapland's 15 € "Husky Park visit" has 48 seats but is a 1 hour visit, not a safari; Huskypoint and Rovaniemi Northern Lights Tours: no live check). Say "one big operator" on screen.

## Video 4: "I asked my AI to book a husky safari. It did it in 22 seconds. Then it stopped to ask me." (about 28 s)

**Question:** What does it look like when an AI books for you, and who stays in control?

**Hook.** On screen: a chat bubble "Book me a husky safari on 13 February, 2 people, 14:00" and a clock "0:00" that runs to "0:22". Voice: "I asked my AI to book a husky safari. It opened a browser and did it in twenty two seconds."

**Beats** (the run is real: run_da626aec0c36d99e2b30df89957cc49a, 4 Dec 2026 10:51 UTC, on our own demo farm, pictures are the masked ones we keep)
1. 0 to 3 s. Hook.
2. 3 to 11 s. The masked step pictures, cut every 1.5 s, each with its step text: "Opened the booking page", "Chose the tour", "Picked Saturday 13 February", "Picked 14:00", "Set 2 people". Clock runs. Voice: "It opens the booking page, picks the tour, the date, the time, two people."
3. 11 to 17 s. "Typed the name. Typed the phone. Typed a message that says an AI sent this." Name and phone are painted over (already masked in the picture). Voice: "It fills in your details, and it says in the message that an AI is writing."
4. 17 to 22 s. **STOP.** The picture freezes, a big pause bar: "Stopped on the last page. Nothing is sent until you say yes." Voice: "Then it stops. Nothing is sent until you say yes."
5. 22 to 26 s. "Yes" appears, the confirmation page: "Request received". Voice: "I say yes. It presses send, and reads the confirmation."
6. 26 to 28 s. On screen small, always: **"Demo farm, run by us. Not a real company."**
7. Last frame: findland.app, "Ask it in ChatGPT or Claude."

**Pictures:** masked screenshots of our own demo farm page (findland.app/hankikoira-husky-farm). The chat UI is a plain drawn bubble, not a copy of ChatGPT or Claude.
**Why send it:** it is the "wait, it can do that?" moment, and it shows the safety (stop for a yes).
**Thin:** a demo farm, not a real business. Real bookings on real sites are not in the video. Timings are the run's own: 7.1 s to the first page, 17.7 s to the stop, 21.9 s to the confirmation (22 s).

## Video 5: "3 things travellers say about Rovaniemi, with how many pages say it" (about 30 s)

**Question:** What should I know before I go that is useful and not obvious?

**Hook.** On screen: **Meeting Santa: 0 €. The photo: 35 €.** Voice: "Meeting Santa in Rovaniemi costs zero euro. The photo costs thirty five."

**Beats** (from local_tips, 13,844 tips indexed, read 4 Dec 2026 11:37 to 15:10 Finnish time)
1. 0 to 3 s. Hook. Small: "6 pages say this".
2. 3 to 10 s. Tip 1: "Entry and parking at Santa Claus Village are free. Crossing the Arctic Circle, meeting Santa and the postmark cost nothing. The official photo: 35 €." Counter: **6 pages**, newest 13 Nov 2026. Voice as the text.
3. 10 to 18 s. Tip 2: "Bus 8 runs all year between the city centre and Santa Claus Village. 15 to 25 minutes." Counter **8 pages**, newest 30 Nov 2026.
4. 18 to 26 s. Tip 3: "Airport to city centre is 10 km. One article estimates a taxi at 35 to 40 €, to the village 20 €. Some drivers charge far more: ask the price first." Counter **5 pages** (price estimate, 25 Oct 2026) and **2 pages** (the warning, 6 May 2026).
5. 26 to 30 s. "From 13,844 tips we hold for Rovaniemi. Each one has its source." Voice: "These come from thirteen thousand eight hundred tips, each with its source."
6. Last frame: findland.app, "Ask it in ChatGPT or Claude: How do I get to Santa Claus Village without a car?"

**Pictures:** counters and a simple route sketch (own drawing). A photo from the home page (outdoors.webp CC0, credit shown) behind the last beat only. No Santa pictures (none we may use).
**Why send it:** to the person who is about to pay for the wrong thing.
**Thin:** these are "travellers and guide writers say", not checked facts. Each is stated as "pages say" with the page count. The taxi price is an article's estimate, not a fixed fare. We say so on screen.

---

## Voice, captions, sources, music

- Voice: OpenAI text to speech, one file per video, kept in `public/voice/`. Model and voice chosen after reading OpenAI's current docs (written in REPORT.md). Key read from `OPENAI_API_KEY` in this repo's `.env.local` by the script only. Never printed.
- Captions: word by word, big, inside the phone safe area (no text in the top 220 px, the bottom 480 px, or the right 140 px). Timed from the real voice file with word timestamps (Whisper `whisper-1` word timestamps if available, otherwise even spread per sentence).
- Source line on every data beat: small, bottom of the safe area, "Source, date, time".
- Music: none. I have not found a track whose licence I have verified for commercial social posts, and a silent bed under a calm voice is fine. A sound effect (soft tick when counters land) is made by us in the build (generated sine tones), so there is no licence question.

## Data per video (one JSON each, tomorrow's video is a new JSON)

`data/aurora-2026-12-04.json`, `data/price-callofthewild.json`, `data/rooms-2026-12-05.json`, `data/book-demo-run.json`, `data/tips-3.json`. One command: `pnpm video data/<file>.json` (voice, captions, render).

---

## Angle changed (4 Dec, from the lead)

All five now sell the habit, not the one fact. Same order in each, 22 to 30 seconds:
1. **Question** in huge words (first 2 seconds).
2. **What it checks** or the phone chat: the question typed, our own card answering, with "Example, 4 Dec 2026" on it. Today's numbers are the example, small and dated.
3. **Proof** (price line, sold out grid, demo run, tips), short.
4. **Connect** in three lines: open ChatGPT or Claude, add findland.app, ask.
5. **Same last frame on all five:** wordmark, findland.app, "Connect once. Ask it any night, any trip."

Questions: 1 "Will I see the northern lights tonight?" 2 "Book my Lapland tours now, or wait?" 3 "Is it already sold out?" 4 "What if your AI chat could book it for you?" 5 "What do travellers wish they knew?". The earlier daily versions stay as `data/aurora-daily.json` and `data/price-daily.json`. Same honesty rules: every number dated, the demo labelled as a demo.
