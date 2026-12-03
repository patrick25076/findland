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
