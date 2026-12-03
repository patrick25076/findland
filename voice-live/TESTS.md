# Turn taking tests: an AI calls the AI

`uv run python selftest.py "<what changed>"` runs six calls at once. A second live model plays the business owner
over the phone's audio path: Twilio media stream format, 8 kHz mu-law, with an echo of the assistant mixed
back in (gain 0.25, 120 ms late). No phone rings. Everything is measured on the owner's side of the line.

- over: times the assistant started speaking while the owner was still speaking. A 0.7 s pause in the middle
  of a sentence (the slow thinker) counts as still speaking. The opening at pickup is not counted.
- cuts: times the assistant's own sentence was cut off while playing. In "talks over" the owner interrupts on
  purpose, so a cut there is the assistant correctly stopping. Anywhere else it is a fault.
- gap: seconds from the owner's last word to the assistant's first word.
- answer: was the right answer recorded (silence: none).

The bar before the phone rings again: five runs in a row with over = 0, no faulty cuts, every answer right,
and gap under about 1.2 s.

| time (UTC) | change | owner behaviour | over | cuts | gap max s | gap avg s | answer right | first audio s | call s |
|---|---|---|---|---|---|---|---|---|---|
| 12:55:19 | 1: one detector (model only), end of turn 800 ms, low start sensitivity, echo gate on playout + 0.4 s guard | quick yes | 0 | 1 | 4.16 | 4.16 | yes (yes) | 1.59 | 34.20 |
| 12:55:19 | 1: one detector (model only), end of turn 800 ms, low start sensitivity, echo gate on playout + 0.4 s guard | slow thinker | 1 | 0 | 8.55 | 6.72 | NO (none) | 1.58 | 110.00 |
| 12:55:19 | 1: one detector (model only), end of turn 800 ms, low start sensitivity, echo gate on playout + 0.4 s guard | talks over | 0 | 0 | 5.84 | 3.73 | yes (yes) | 1.34 | 32.70 |
| 12:55:19 | 1: one detector (model only), end of turn 800 ms, low start sensitivity, echo gate on playout + 0.4 s guard | another time | 0 | 1 | - | - | yes (other_time) | 1.23 | 39.90 |
| 12:55:19 | 1: one detector (model only), end of turn 800 ms, low start sensitivity, echo gate on playout + 0.4 s guard | long rambling | 0 | 0 | 5.80 | 3.64 | yes (yes) | 1.15 | 49.30 |
| 12:55:19 | 1: one detector (model only), end of turn 800 ms, low start sensitivity, echo gate on playout + 0.4 s guard | silence | 0 | 0 | - | - | yes (none) | 1.05 | 28.90 |
| 12:57:13 | 2: echo gate compares the line with the assistant's own level (barge-in needs half of it for 0.3 s); at most two silence prompts per call | quick yes | 0 | 0 | 1.46 | 1.46 | yes (yes) | 1.67 | 22.50 |
| 12:57:13 | 2: echo gate compares the line with the assistant's own level (barge-in needs half of it for 0.3 s); at most two silence prompts per call | slow thinker | 0 | 0 | 4.15 | 4.15 | yes (yes) | 1.43 | 39.10 |
| 12:57:13 | 2: echo gate compares the line with the assistant's own level (barge-in needs half of it for 0.3 s); at most two silence prompts per call | talks over | 0 | 0 | 4.48 | 3.14 | yes (yes) | 1.34 | 30.70 |
| 12:57:13 | 2: echo gate compares the line with the assistant's own level (barge-in needs half of it for 0.3 s); at most two silence prompts per call | another time | 0 | 0 | - | - | yes (other_time) | 1.22 | 37.40 |
| 12:57:13 | 2: echo gate compares the line with the assistant's own level (barge-in needs half of it for 0.3 s); at most two silence prompts per call | long rambling | 0 | 0 | 3.91 | 3.91 | yes (yes) | 1.14 | 54.80 |
| 12:57:13 | 2: echo gate compares the line with the assistant's own level (barge-in needs half of it for 0.3 s); at most two silence prompts per call | silence | 0 | 0 | - | - | yes (none) | 1.06 | 30.20 |
| 12:58:09 | 2b: same settings, one call, gap also logged by the service | quick yes | 0 | 0 | 5.60 | 5.60 | yes (yes) | 1.15 | 32.50 |
| 12:59:35 | 3: closing sentence first, then the tool in the same turn; end of turn 700 ms, end sensitivity back to default | quick yes | 0 | 0 | - | - | yes (yes) | 1.56 | 29.40 |
| 12:59:35 | 3: closing sentence first, then the tool in the same turn; end of turn 700 ms, end sensitivity back to default | slow thinker | 0 | 0 | - | - | yes (yes) | 1.53 | 41.20 |
| 12:59:35 | 3: closing sentence first, then the tool in the same turn; end of turn 700 ms, end sensitivity back to default | talks over | 1 | 1 | - | - | yes (yes) | 1.32 | 28.30 |
| 12:59:35 | 3: closing sentence first, then the tool in the same turn; end of turn 700 ms, end sensitivity back to default | another time | 0 | 0 | 1.32 | 1.32 | yes (other_time) | 1.22 | 22.60 |
| 12:59:35 | 3: closing sentence first, then the tool in the same turn; end of turn 700 ms, end sensitivity back to default | long rambling | 0 | 0 | 1.16 | 1.16 | yes (yes) | 1.16 | 49.90 |
| 12:59:35 | 3: closing sentence first, then the tool in the same turn; end of turn 700 ms, end sensitivity back to default | silence | 0 | 0 | - | - | yes (none) | 1.12 | 30.30 |
| 13:00:48 | 3b: same service settings; the test now detects every assistant turn (it missed some before) | quick yes | 0 | 0 | 1.37 | 1.28 | yes (yes) | 1.62 | 26.90 |
| 13:00:48 | 3b: same service settings; the test now detects every assistant turn (it missed some before) | slow thinker | 1 | 0 | 4.01 | 2.73 | yes (yes) | 1.55 | 38.10 |
| 13:00:48 | 3b: same service settings; the test now detects every assistant turn (it missed some before) | talks over | 0 | 0 | 1.79 | 1.62 | yes (yes) | 1.60 | 28.70 |
| 13:00:48 | 3b: same service settings; the test now detects every assistant turn (it missed some before) | another time | 0 | 0 | 1.58 | 1.48 | yes (other_time) | 1.32 | 31.10 |
| 13:00:48 | 3b: same service settings; the test now detects every assistant turn (it missed some before) | long rambling | 0 | 0 | 1.62 | 1.48 | yes (yes) | 1.09 | 53.50 |
| 13:00:48 | 3b: same service settings; the test now detects every assistant turn (it missed some before) | silence | 0 | 0 | - | - | yes (none) | 0.96 | 29.50 |
| 13:03:12 | 4: end of turn 850 ms (was 700) | quick yes | 0 | 0 | 6.80 | 3.21 | yes (yes) | 1.56 | 26.50 |
| 13:03:12 | 4: end of turn 850 ms (was 700) | slow thinker | 0 | 0 | 2.16 | 1.86 | yes (yes) | 1.41 | 40.10 |
| 13:03:12 | 4: end of turn 850 ms (was 700) | talks over | 0 | 0 | 1.47 | 1.46 | yes (yes) | 1.42 | 27.00 |
| 13:03:12 | 4: end of turn 850 ms (was 700) | another time | 0 | 0 | 1.67 | 1.57 | yes (other_time) | 1.35 | 31.60 |
| 13:03:12 | 4: end of turn 850 ms (was 700) | long rambling | 1 | 1 | 8.53 | 3.85 | yes (yes) | 1.22 | 51.30 |
| 13:03:12 | 4: end of turn 850 ms (was 700) | silence | 0 | 0 | - | - | yes (none) | 1.02 | 29.20 |
| 13:04:43 | 5: nothing more is said once the answer is recorded and the closing has played | quick yes | 0 | 0 | 6.82 | 6.75 | NO (none) | 1.65 | 34.70 |
| 13:04:43 | 5: nothing more is said once the answer is recorded and the closing has played | slow thinker | 0 | 0 | 1.55 | 1.49 | yes (yes) | 1.40 | 38.30 |
| 13:04:43 | 5: nothing more is said once the answer is recorded and the closing has played | talks over | 0 | 0 | 1.56 | 1.46 | yes (yes) | 1.45 | 27.70 |
| 13:04:43 | 5: nothing more is said once the answer is recorded and the closing has played | another time | 0 | 0 | - | - | NO (none) | 1.21 | 37.40 |
| 13:04:43 | 5: nothing more is said once the answer is recorded and the closing has played | long rambling | 0 | 0 | 3.49 | 2.09 | yes (yes) | 1.11 | 53.30 |
| 13:04:43 | 5: nothing more is said once the answer is recorded and the closing has played | silence | 0 | 0 | - | - | yes (none) | 1.03 | 29.70 |
| 13:06:35 | 6: guard after playout 0.15 s (was 0.4), start sensitivity default (was low); three calls at a time | quick yes | 0 | 0 | 1.45 | 1.44 | yes (yes) | 1.46 | 27.30 |
| 13:06:35 | 6: guard after playout 0.15 s (was 0.4), start sensitivity default (was low); three calls at a time | slow thinker | 0 | 0 | 1.89 | 1.68 | yes (yes) | 1.27 | 39.60 |
| 13:06:35 | 6: guard after playout 0.15 s (was 0.4), start sensitivity default (was low); three calls at a time | talks over | 0 | 0 | 1.50 | 1.46 | yes (yes) | 1.16 | 26.50 |
| 13:06:35 | 6: guard after playout 0.15 s (was 0.4), start sensitivity default (was low); three calls at a time | another time | 0 | 0 | 3.56 | 2.14 | yes (other_time) | 0.92 | 30.20 |
| 13:06:35 | 6: guard after playout 0.15 s (was 0.4), start sensitivity default (was low); three calls at a time | long rambling | 0 | 0 | 1.51 | 1.40 | yes (yes) | 0.89 | 46.80 |
| 13:06:35 | 6: guard after playout 0.15 s (was 0.4), start sensitivity default (was low); three calls at a time | silence | 0 | 0 | - | - | yes (none) | 0.95 | 29.00 |
| 13:08:18 | 7: thinking level minimal (was low) | quick yes | 0 | 0 | 2.41 | 1.93 | yes (yes) | 1.64 | 28.60 |
| 13:08:18 | 7: thinking level minimal (was low) | slow thinker | 0 | 0 | 3.45 | 2.40 | yes (yes) | 1.42 | 33.90 |
| 13:08:18 | 7: thinking level minimal (was low) | talks over | 0 | 0 | 1.58 | 1.55 | yes (yes) | 1.22 | 32.20 |
| 13:08:18 | 7: thinking level minimal (was low) | another time | 0 | 0 | 3.85 | 2.60 | yes (other_time) | 0.93 | 25.20 |
| 13:08:18 | 7: thinking level minimal (was low) | long rambling | 0 | 0 | 3.53 | 2.43 | yes (yes) | 0.98 | 50.60 |
| 13:08:18 | 7: thinking level minimal (was low) | silence | 0 | 0 | - | - | yes (none) | 0.91 | 29.00 |
| 13:10:04 | 8.1: end of turn 750 ms (was 850), thinking back to low; final settings, run 1 of 3 in a row | quick yes | 0 | 0 | 3.40 | 2.04 | yes (yes) | 1.35 | 28.00 |
| 13:10:04 | 8.1: end of turn 750 ms (was 850), thinking back to low; final settings, run 1 of 3 in a row | slow thinker | 1 | 1 | 3.91 | 2.68 | NO (other_time) | 1.18 | 32.10 |
| 13:10:04 | 8.1: end of turn 750 ms (was 850), thinking back to low; final settings, run 1 of 3 in a row | talks over | 0 | 0 | 1.37 | 1.37 | yes (yes) | 1.07 | 28.20 |
| 13:10:04 | 8.1: end of turn 750 ms (was 850), thinking back to low; final settings, run 1 of 3 in a row | another time | 0 | 0 | 1.51 | 1.40 | yes (other_time) | 1.13 | 31.50 |
| 13:10:04 | 8.1: end of turn 750 ms (was 850), thinking back to low; final settings, run 1 of 3 in a row | long rambling | 1 | 0 | 1.33 | 1.33 | yes (yes) | 0.89 | 44.60 |
| 13:10:04 | 8.1: end of turn 750 ms (was 850), thinking back to low; final settings, run 1 of 3 in a row | silence | 0 | 0 | - | - | yes (none) | 0.94 | 29.20 |
| 13:11:17 | 8.2: end of turn 750 ms (was 850), thinking back to low; final settings, run 2 of 3 in a row | quick yes | 0 | 0 | 1.55 | 1.53 | yes (yes) | 1.28 | 28.50 |
| 13:11:17 | 8.2: end of turn 750 ms (was 850), thinking back to low; final settings, run 2 of 3 in a row | slow thinker | 0 | 0 | 1.48 | 1.42 | yes (yes) | 1.14 | 37.40 |
| 13:11:17 | 8.2: end of turn 750 ms (was 850), thinking back to low; final settings, run 2 of 3 in a row | talks over | 0 | 0 | 1.53 | 1.45 | yes (yes) | 1.11 | 28.70 |
| 13:11:17 | 8.2: end of turn 750 ms (was 850), thinking back to low; final settings, run 2 of 3 in a row | another time | 0 | 0 | 1.40 | 1.33 | yes (other_time) | 0.94 | 31.50 |
| 13:11:17 | 8.2: end of turn 750 ms (was 850), thinking back to low; final settings, run 2 of 3 in a row | long rambling | 0 | 0 | 1.26 | 1.18 | yes (yes) | 0.93 | 42.80 |
| 13:11:17 | 8.2: end of turn 750 ms (was 850), thinking back to low; final settings, run 2 of 3 in a row | silence | 0 | 0 | - | - | yes (none) | 0.97 | 30.00 |
| 13:12:32 | 8.3: end of turn 750 ms (was 850), thinking back to low; final settings, run 3 of 3 in a row | quick yes | 0 | 0 | 1.41 | 1.39 | yes (yes) | 1.38 | 28.50 |
| 13:12:32 | 8.3: end of turn 750 ms (was 850), thinking back to low; final settings, run 3 of 3 in a row | slow thinker | 0 | 0 | 2.72 | 2.18 | yes (yes) | 1.11 | 41.80 |
| 13:12:32 | 8.3: end of turn 750 ms (was 850), thinking back to low; final settings, run 3 of 3 in a row | talks over | 0 | 0 | 1.24 | 1.24 | yes (yes) | 1.08 | 21.40 |
| 13:12:32 | 8.3: end of turn 750 ms (was 850), thinking back to low; final settings, run 3 of 3 in a row | another time | 0 | 0 | 1.46 | 1.33 | yes (other_time) | 0.93 | 32.00 |
| 13:12:32 | 8.3: end of turn 750 ms (was 850), thinking back to low; final settings, run 3 of 3 in a row | long rambling | 0 | 0 | 1.42 | 1.35 | yes (yes) | 0.92 | 46.00 |
| 13:12:32 | 8.3: end of turn 750 ms (was 850), thinking back to low; final settings, run 3 of 3 in a row | silence | 0 | 0 | - | - | NO (no) | 0.92 | 29.70 |
| 13:14:18 | 9.1: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | quick yes | 0 | 0 | 3.73 | 2.22 | yes (yes) | 1.37 | 26.80 |
| 13:14:18 | 9.1: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | slow thinker | 1 | 0 | 8.33 | 3.75 | yes (yes) | 1.21 | 50.10 |
| 13:14:18 | 9.1: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | talks over | 0 | 0 | 3.20 | 2.07 | yes (yes) | 1.12 | 26.90 |
| 13:14:18 | 9.1: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | another time | 0 | 0 | 1.43 | 1.43 | yes (other_time) | 1.10 | 30.10 |
| 13:14:18 | 9.1: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | long rambling | 0 | 0 | 1.42 | 1.39 | yes (yes) | 1.00 | 48.10 |
| 13:14:18 | 9.1: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | silence | 0 | 0 | - | - | yes (none) | 0.86 | 30.40 |
| 13:15:40 | 9.2: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | quick yes | 0 | 0 | 1.43 | 1.40 | yes (yes) | 1.10 | 32.80 |
| 13:15:40 | 9.2: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | slow thinker | 0 | 0 | 1.62 | 1.54 | yes (yes) | 1.15 | 36.60 |
| 13:15:40 | 9.2: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | talks over | 0 | 0 | 1.48 | 1.47 | yes (yes) | 0.87 | 26.90 |
| 13:15:40 | 9.2: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | another time | 0 | 0 | 1.57 | 1.46 | yes (other_time) | 0.85 | 31.20 |
| 13:15:40 | 9.2: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | long rambling | 0 | 0 | 1.70 | 1.67 | yes (yes) | 0.91 | 47.70 |
| 13:15:40 | 9.2: end of turn back to 850 ms; no answer can be recorded if the owner never spoke | silence | 0 | 0 | - | - | yes (none) | 0.90 | 29.40 |

## Talking like a customer (task voice4, from 15:40 Finnish time on 3 Dec)

The owner's feedback on a real call: too fast, everything at once, not a conversation. New columns: words and
booking facts in the opening (target 0 facts), the longest turn in words (target under 15), words per second
(target 2.2 to 2.8), seconds of audio the model produced against seconds that reached the phone line (equal
means nothing skipped or sped up). On the line itself: holes (gaps over 120 ms between frames inside a turn),
burst (most frames arriving within 100 ms, real time is 5 or 6) and frames that are not 20 ms of mu-law.
"piece by piece" is the realistic owner: "Yes?", "Sure, what do you need?", "For when?", "How many?", "What
name?". "loud hall" is the same owner with steady noise on the line.

| time (UTC) | change | owner behaviour | opening words | opening facts | longest turn | w/s | model s | line s | holes | burst | odd frames | over | cuts | gap avg s | answer right | call s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 13:42:12 | v4.2: playout clock (one 20 ms frame per 20 ms), noise gate, slower pace asked, 14 word opening | piece by piece | 14 | 0 | 14 | 2.80 | 18.58 | 16.56 | 0 | 6 | 0 | 0 | 0 | 2.11 | yes (yes) | 46.90 |
| 13:42:12 | v4.2: playout clock (one 20 ms frame per 20 ms), noise gate, slower pace asked, 14 word opening | loud hall | 4 | 0 | 8 | 1.87 | 15.47 | 13.68 | 0 | 6 | 0 | 0 | 0 | 1.61 | yes (yes) | 49.20 |
| 13:42:12 | v4.2: playout clock (one 20 ms frame per 20 ms), noise gate, slower pace asked, 14 word opening | quick yes | 5 | 0 | 7 | 1.89 | 14.78 | 13.66 | 0 | 6 | 0 | 0 | 0 | 1.59 | yes (yes) | 34.20 |
| 13:44:15 | v4.3: slow calm voice in the persona line | piece by piece | 16 | 0 | 16 | 2.86 | 17.46 | 14.78 | 0 | 6 | 0 | 0 | 0 | 1.44 | yes (yes) | 38.40 |
| 13:44:15 | v4.3: slow calm voice in the persona line | loud hall | 5 | 0 | 6 | 1.58 | 15.83 | 14.24 | 0 | 6 | 0 | 0 | 0 | 1.54 | yes (yes) | 38.30 |
| 13:44:15 | v4.3: slow calm voice in the persona line | another time | 14 | 0 | 14 | 2.53 | 12.64 | 10.90 | 0 | 6 | 0 | 0 | 0 | 1.43 | yes (other_time) | 27.90 |
| 13:45:28 | v4.4: the call ends only after the phone has played the whole goodbye | piece by piece | 5 | 0 | 8 | 1.88 | 15.92 | 14.36 | 0 | 6 | 0 | 0 | 0 | 1.52 | yes (yes) | 37.50 |
| 13:45:28 | v4.4: the call ends only after the phone has played the whole goodbye | loud hall | 14 | 0 | 14 | 2.73 | 16.46 | 14.92 | 0 | 6 | 0 | 0 | 0 | 1.53 | yes (yes) | 37.40 |
| 13:46:34 | v4.4b: same, per-turn line seconds logged | piece by piece | 14 | 0 | 14 | 2.53 | 18.19 | 15.86 | 0 | 6 | 0 | 0 | 0 | 1.67 | yes (yes) | 40.10 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | piece by piece | 5 | 0 | 8 | 2.26 | 17.09 | 15.48 | 0 | 7 | 0 | 0 | 0 | 1.49 | yes (yes) | 38.00 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | loud hall | 3 | 0 | 8 | 2.11 | 17.90 | 16.14 | 0 | 6 | 0 | 0 | 0 | 1.52 | yes (yes) | 39.60 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | quick yes | 14 | 0 | 14 | 2.90 | 14.28 | 12.42 | 0 | 6 | 0 | 0 | 0 | 1.54 | yes (yes) | 32.10 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | slow thinker | 14 | 0 | 14 | 3.08 | 13.49 | 12.00 | 1 | 11 | 0 | 1 | 0 | 1.59 | yes (yes) | 41.80 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | talks over | 14 | 0 | 14 | 3.02 | 16.55 | 14.22 | 0 | 10 | 0 | 0 | 0 | 1.57 | yes (yes) | 39.00 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | another time | 14 | 0 | 14 | 2.95 | 14.37 | 11.86 | 1 | 6 | 0 | 0 | 0 | 1.52 | yes (other_time) | 34.90 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | long rambling | 4 | 0 | 11 | 2.26 | 14.59 | 12.82 | 0 | 6 | 0 | 0 | 0 | 1.53 | yes (yes) | 46.40 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | says no | 14 | 0 | 14 | 2.92 | 12.33 | 10.62 | 0 | 6 | 0 | 0 | 0 | 1.41 | yes (no) | 28.90 |
| 13:49:47 | v4.5: shipped build on the live service, all eight owners | silence | 14 | 0 | 14 | 2.67 | 11.08 | 9.00 | 2 | 6 | 0 | 0 | 0 | - | yes (none) | 27.90 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | piece by piece | 14 | 0 | 14 | 2.36 | 17.55 | 17.40 | 0/0 | 10 | 0 | 0 | 0 | 1.42 | yes (yes) | 40.50 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | loud hall | 14 | 0 | 14 | 2.24 | 17.40 | 17.40 | 0/0 | 10 | 0 | 0 | 0 | 1.81 | yes (yes) | 41.60 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | quick yes | 12 | 0 | 12 | 2.38 | 15.55 | 16.40 | 0/0 | 6 | 0 | 0 | 0 | 1.37 | yes (yes) | 36.20 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | slow thinker | 4 | 0 | 10 | 1.95 | 16.22 | 16.88 | 0/0 | 10 | 0 | 1 | 0 | 3.27 | yes (yes) | 62.70 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | talks over | 14 | 0 | 14 | 2.81 | 12.12 | 12.46 | 0/0 | 6 | 0 | 0 | 0 | 1.46 | yes (yes) | 32.40 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | another time | 14 | 0 | 14 | 2.52 | 14.75 | 14.26 | 0/0 | 10 | 0 | 0 | 0 | 1.57 | yes (other_time) | 35.90 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | long rambling | 5 | 0 | 8 | 1.88 | 15.52 | 15.92 | 0/0 | 10 | 0 | 0 | 0 | 1.43 | yes (yes) | 60.00 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | says no | 14 | 0 | 14 | 2.69 | 11.90 | 11.14 | 0/0 | 6 | 0 | 0 | 0 | 1.71 | yes (no) | 28.90 |
| 13:53:35 | v4.6: speech slowed 1.18x on the line (pitch kept), 200 ms start buffer | silence | 14 | 0 | 14 | 2.60 | 9.16 | 9.22 | 0/0 | 6 | 0 | 0 | 0 | - | yes (none) | 26.40 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | piece by piece | 14 | 0 | 14 | 2.13 | 16.07 | 17.84 | 0/0 | 6 | 0 | 0 | 0 | 1.51 | yes (yes) | 40.70 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | loud hall | 14 | 0 | 14 | 2.30 | 16.79 | 17.84 | 0/0 | 6 | 0 | 0 | 0 | 1.71 | yes (yes) | 41.30 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | quick yes | 14 | 0 | 14 | 2.54 | 12.87 | 13.38 | 0/0 | 6 | 0 | 0 | 0 | 1.59 | yes (yes) | 31.40 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | slow thinker | 14 | 0 | 14 | 2.23 | 17.34 | 18.80 | 0/0 | 10 | 0 | 2 | 0 | 1.36 | yes (yes) | 64.70 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | talks over | 15 | 0 | 15 | 2.09 | 14.39 | 15.32 | 0/0 | 6 | 0 | 0 | 0 | 1.59 | yes (yes) | 39.90 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | another time | 4 | 0 | 11 | 1.59 | 14.70 | 15.74 | 0/0 | 6 | 0 | 0 | 0 | 1.61 | yes (other_time) | 37.70 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | long rambling | 14 | 0 | 14 | 2.60 | 13.22 | 14.22 | 0/0 | 7 | 0 | 0 | 0 | 1.64 | yes (yes) | 48.80 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | says no | 14 | 0 | 14 | 2.25 | 12.49 | 12.88 | 0/0 | 9 | 0 | 0 | 0 | 1.71 | yes (no) | 30.90 |
| 13:56:06 | v4.7: slowed 1.22x, end of turn 1000 ms (was 850) | silence | 14 | 0 | 14 | 2.42 | 8.85 | 9.52 | 0/0 | 6 | 0 | 0 | 0 | - | yes (none) | 26.40 |
| 13:58:46 | v4.8: opening example 13 words | piece by piece | 13 | 0 | 13 | 2.27 | 17.62 | 18.98 | 0/0 | 10 | 0 | 0 | 0 | 1.60 | yes (yes) | 41.60 |
| 13:58:46 | v4.8: opening example 13 words | loud hall | 14 | 0 | 14 | 2.53 | 16.74 | 17.80 | 0/0 | 10 | 0 | 0 | 0 | 1.62 | yes (yes) | 41.10 |
| 13:58:46 | v4.8: opening example 13 words | quick yes | 4 | 0 | 8 | 1.97 | 15.46 | 16.78 | 0/0 | 6 | 0 | 0 | 0 | 1.62 | yes (yes) | 37.20 |
| 13:58:46 | v4.8: opening example 13 words | slow thinker | 13 | 0 | 13 | 2.20 | 15.82 | 16.82 | 0/0 | 10 | 0 | 1 | 0 | 1.52 | yes (yes) | 51.70 |
| 13:58:46 | v4.8: opening example 13 words | talks over | 13 | 0 | 13 | 2.34 | 14.31 | 14.94 | 0/0 | 6 | 0 | 0 | 0 | 1.63 | yes (yes) | 39.20 |
| 13:58:46 | v4.8: opening example 13 words | another time | 15 | 0 | 15 | 2.57 | 12.55 | 12.86 | 0/0 | 6 | 0 | 0 | 0 | 1.56 | yes (other_time) | 31.20 |
| 13:58:46 | v4.8: opening example 13 words | long rambling | 5 | 0 | 8 | 1.65 | 15.92 | 16.96 | 0/0 | 10 | 0 | 0 | 0 | 1.55 | yes (yes) | 55.20 |
| 13:58:46 | v4.8: opening example 13 words | says no | 5 | 0 | 10 | 1.60 | 11.65 | 11.84 | 0/0 | 6 | 0 | 0 | 0 | 1.68 | yes (no) | 30.20 |
| 13:58:46 | v4.8: opening example 13 words | silence | 5 | 0 | 6 | 1.43 | 9.04 | 10.50 | 0/0 | 6 | 0 | 0 | 0 | - | yes (none) | 27.70 |
