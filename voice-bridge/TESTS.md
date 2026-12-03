# Self-test runs

An AI owner answers the assistant's call over the bridge's own audio path (`harness/simulate.py`).
One thing is changed at a time. The "change" column says what was different from the row above.

- first audio: seconds from pickup to the assistant's first sound
- spoke over: times the assistant talked over the owner (started while the owner was talking or pausing
  mid-answer, or kept talking more than 1.5 s after the owner started)
- cut own: times the assistant's own sentence was cut in the middle
- gap: seconds from the owner's last word to the assistant's first, median / worst
- a run is clean when the right answer is recorded, spoke over is 0, cut own is 0 (1 allowed when the owner
  talks over it), first audio is within 1 s after the owner's hello (2.3 s when nobody speaks: from 13:30 the
  assistant lets the person who picks up speak first and waits 2 s for it), median gap up to 1.5 s,
  worst gap up to 2.5 s, and the model never stalled

| time (UTC) | change | owner | model | first audio s | spoke over | cut own | gap s | recorded | verdict |
|---|---|---|---|---|---|---|---|---|---|
| 13:20 | first run: key loads (empty variable counted as set before) | quick_yes | gemini-4-live | None | 0 | 0 | - | could_not_reach (want yes) | recorded could_not_reach, expected yes; first audio Nones; errors: ['+306ms ladder exhausted: no rung produced audio'] |
| 13:20 | first run: key loads (empty variable counted as set before) | slow_thinker | gemini-4-live | None | 0 | 0 | - | could_not_reach (want yes) | recorded could_not_reach, expected yes; first audio Nones; errors: ['+330ms ladder exhausted: no rung produced audio'] |
| 13:20 | first run: key loads (empty variable counted as set before) | talks_over | gemini-4-live | None | 0 | 0 | - | could_not_reach (want yes) | recorded could_not_reach, expected yes; first audio Nones; errors: ['+345ms ladder exhausted: no rung produced audio'] |
| 13:20 | first run: key loads (empty variable counted as set before) | other_time | gemini-4-live | None | 0 | 0 | - | could_not_reach (want other_time) | recorded could_not_reach, expected other_time; first audio Nones; errors: ['+290ms ladder exhausted: no rung produced audio'] |
| 13:20 | first run: key loads (empty variable counted as set before) | rambling | gemini-4-live | None | 0 | 0 | - | could_not_reach (want yes) | recorded could_not_reach, expected yes; first audio Nones; errors: ['+257ms ladder exhausted: no rung produced audio'] |
| 13:20 | first run: key loads (empty variable counted as set before) | silence | gemini-4-live | None | 0 | 0 | - | could_not_reach (want could_not_reach) | first audio Nones; errors: ['+241ms ladder exhausted: no rung produced audio'] |
| 13:22 | live API version v1beta (the SDK default v1 answered 404) | quick_yes | gemini-4-live | 1.06 | 0 | 1 | 1.18 / 5.08 | yes (want yes) | cut its own sentence; slow replies (median 1.18s, worst 5.08s) |
| 13:23 | live API version v1beta (the SDK default v1 answered 404) | slow_thinker | gemini-4-live | 0.96 | 1 | 0 | 3.1 / 5.06 | yes (want yes) | spoke over the owner 1x; slow replies (median 3.1s, worst 5.06s) |
| 13:24 | live API version v1beta (the SDK default v1 answered 404) | talks_over | gemini-4-live | 0.88 | 0 | 2 | 1.14 / 1.16 | yes (want yes) | cut its own sentence |
| 13:24 | live API version v1beta (the SDK default v1 answered 404) | other_time | gemini-4-live | 0.9 | 0 | 2 | 1.16 / 1.22 | other_time 2026-12-04T11:00 (want other_time) | cut its own sentence; 1 hang(s) |
| 13:25 | live API version v1beta (the SDK default v1 answered 404) | rambling | gemini-4-live | 1.14 | 0 | 1 | 1.12 / 3.02 | yes (want yes) | cut its own sentence; slow replies (median 1.12s, worst 3.02s) |
| 13:26 | live API version v1beta (the SDK default v1 answered 404) | silence | gemini-4-live | 1.06 | 0 | 0 | - | could_not_reach (want could_not_reach) | clean |
| 13:28 | opening waits for the owner's pickup hello (up to 3 s), hello not sent to the model | quick_yes | gemini-4-live | 1.54 | 0 | 1 | 1.16 / 1.24 | yes (want yes) | cut its own sentence; first audio 1.54s |
| 13:29 | opening waits for the owner's pickup hello (up to 3 s), hello not sent to the model | slow_thinker | gemini-4-live | 1.32 | 2 | 0 | 1.38 / 2.0 | yes (want yes) | no leg ended within 90 s; spoke over the owner 2x |
| 13:28 | opening waits for the owner's pickup hello (up to 3 s), hello not sent to the model | talks_over | gemini-4-live | 1.06 | 0 | 2 | 1.26 / 1.88 | yes (want yes) | cut its own sentence |
| 13:28 | opening waits for the owner's pickup hello (up to 3 s), hello not sent to the model | other_time | gemini-4-live | 1.36 | 0 | 1 | 1.22 / 1.24 | other_time 2026-12-04T11:00 (want other_time) | cut its own sentence |
| 13:28 | opening waits for the owner's pickup hello (up to 3 s), hello not sent to the model | rambling | gemini-4-live | 1.12 | 0 | 1 | 1.12 / 1.14 | yes (want yes) | cut its own sentence |
| 13:28 | opening waits for the owner's pickup hello (up to 3 s), hello not sent to the model | silence | gemini-4-live | 1.32 | 0 | 0 | - | could_not_reach (want could_not_reach) | clean |
| 13:30 | the owner speaks first: opening waits for the end of the hello, or 2 s of nothing | quick_yes | gemini-4-live | 3.26 | 0 | 0 | 1.12 / 1.98 | yes (want yes) | clean |
| 13:30 | the owner speaks first: opening waits for the end of the hello, or 2 s of nothing | slow_thinker | gemini-4-live | 2.24 | 4 | 1 | 1.2 / 1.58 | yes (want yes) | spoke over the owner 4x; cut its own sentence |
| 13:30 | the owner speaks first: opening waits for the end of the hello, or 2 s of nothing | talks_over | gemini-4-live | 3.3 | 0 | 1 | 1.08 / 1.26 | yes (want yes) | clean |
| 13:30 | the owner speaks first: opening waits for the end of the hello, or 2 s of nothing | other_time | gemini-4-live | 3.06 | 0 | 0 | 1.44 / 1.56 | other_time 2026-12-04T11:00 (want other_time) | clean |
| 13:31 | the owner speaks first: opening waits for the end of the hello, or 2 s of nothing | rambling | gemini-4-live | 2.98 | 0 | 0 | 0.38 / 0.38 | could_not_reach (want yes) | no leg ended within 90 s; recorded could_not_reach, expected yes; 1 hang(s) |
| 13:30 | the owner speaks first: opening waits for the end of the hello, or 2 s of nothing | silence | gemini-4-live | 2.04 | 0 | 0 | - | could_not_reach (want could_not_reach) | clean |
| 13:32 | instruction: silent while the owner thinks; the goodbye sentence goes with record_answer, no other words around it | quick_yes | gemini-4-live | 3.18 | 0 | 0 | 1.16 / 1.24 | yes (want yes) | clean |
| 13:32 | instruction: silent while the owner thinks; the goodbye sentence goes with record_answer, no other words around it | slow_thinker | gemini-4-live | 3.14 | 4 | 2 | 1.36 / 1.64 | yes (want yes) | spoke over the owner 4x; cut its own sentence; first audio 3.14s |
| 13:32 | instruction: silent while the owner thinks; the goodbye sentence goes with record_answer, no other words around it | talks_over | gemini-4-live | 3.08 | 0 | 1 | 1.2 / 1.38 | yes (want yes) | clean |
| 13:32 | instruction: silent while the owner thinks; the goodbye sentence goes with record_answer, no other words around it | other_time | gemini-4-live | 3.14 | 0 | 1 | 1.23 / 1.7 | other_time 2026-12-04T11:00 (want other_time) | cut its own sentence |
| 13:32 | instruction: silent while the owner thinks; the goodbye sentence goes with record_answer, no other words around it | rambling | gemini-4-live | 2.94 | 0 | 0 | 1.28 / 1.42 | yes (want yes) | clean |
| 13:32 | instruction: silent while the owner thinks; the goodbye sentence goes with record_answer, no other words around it | silence | gemini-4-live | 2.04 | 0 | 0 | - | could_not_reach (want could_not_reach) | clean |

## From 13:36 UTC: the conversation spec (one thing per turn, no fixed opening)

The project owner's feedback after a real call from the other engine: everything at once, too fast, like a
script. The assistant now opens with one short sentence and gives what, when, how many and the name one piece
per turn. New owner `realistic` ("Yes?", "Sure, what do you need?", "For when?", "How many?", "What name?").
The assistant lets the person who picks up speak first and waits 1.5 s for it.

- words/s: the assistant's words divided by the seconds of its audio on the line (target 2.2 to 2.8, over 3 fails)
- opening / longest: words in the opening sentence / words in the longest turn (over 18 fails, target under 15).
  A turn here is one transcript line of the assistant, so two short sentences said back to back count together
- first audio: within 1 s after the owner's hello, or 1.8 s when nobody speaks

| time (UTC) | change | owner | model | first audio s | spoke over | cut own | gap s | words/s | opening / longest | recorded | verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 13:36 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | quick_yes | gemini-4-live | 1.7 | 0 | 1 | 1.38 / 15.34 | 3.9 | 6 / 11 | yes (want yes) | cut its own sentence; slow replies (median 1.38s, worst 15.34s); 1 hang(s); speaks 3.9 words/s |
| 13:36 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | slow_thinker | gemini-4-live | 1.64 | 3 | 0 | 1.26 / 1.26 | 4.2 | 12 / 12 | yes (want yes) | spoke over the owner 3x; speaks 4.2 words/s |
| 13:36 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | talks_over | gemini-4-live | 3.28 | 0 | 0 | 1.12 / 1.32 | 3.5 | 16 / 18 | yes (want yes) | speaks 3.5 words/s |
| 13:36 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | other_time | gemini-4-live | 3.3 | 0 | 0 | 1.12 / 1.22 | 2.1 | 6 / 11 | other_time 2026-12-04T11:00 (want other_time) | clean |
| 13:36 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | rambling | gemini-4-live | 3.2 | 0 | 0 | 1.14 / 1.74 | 3.7 | 16 / 16 | yes (want yes) | speaks 3.7 words/s |
| 13:35 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | silence | gemini-4-live | 1.6 | 0 | 0 | - | 2.2 | 5 / 10 | could_not_reach (want could_not_reach) | clean |
| 13:36 | conversation spec: short opening, one piece per turn; thinking hold; nothing played after the goodbye | realistic | gemini-4-live | 2.2 | 0 | 0 | 1.2 / 1.4 | 3.5 | 13 / 13 | yes (want yes) | speaks 3.5 words/s |
| 13:38 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | quick_yes | gemini-4-live | 1.74 | 0 | 0 | 1.18 / 1.4 | 3.1 | 10 / 10 | yes (want yes) | speaks 3.1 words/s |
| 13:38 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | slow_thinker | gemini-4-live | 1.54 | 3 | 2 | 1.1 / 1.32 | 2.7 | 6 / 10 | yes (want yes) | spoke over the owner 3x; cut its own sentence |
| 13:37 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | talks_over | gemini-4-live | 1.76 | 0 | 0 | 1.29 / 1.5 | 3.0 | 13 / 13 | yes (want yes) | clean |
| 13:37 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | other_time | gemini-4-live | 1.56 | 0 | 0 | 1.18 / 1.26 | 3.0 | 16 / 16 | other_time 2026-12-04T11:00 (want other_time) | clean |
| 13:38 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | rambling | gemini-4-live | 1.64 | 0 | 0 | 1.14 / 1.24 | 2.9 | 13 / 13 | yes (want yes) | clean |
| 13:37 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | silence | gemini-4-live | 1.54 | 0 | 0 | - | 3.4 | 16 / 16 | could_not_reach (want could_not_reach) | speaks 3.4 words/s |
| 13:38 | fallback model gets no thinking level (3.8 refused it); sim: hello at pickup, pauses only mid-answer; pace from the model's own audio | realistic | gemini-4-live | 1.38 | 0 | 0 | 1.35 / 1.44 | 3.2 | 16 / 16 | yes (want yes) | speaks 3.2 words/s |
| 13:39 | instruction: slow pace said stronger; sim: the pickup hello is not delayed by the thinker's pause | slow_thinker | gemini-4-live | 1.88 | 1 | 0 | 1.08 / 1.66 | 2.6 | 12 / 12 | yes (want yes) | spoke over the owner 1x |
| 13:39 | instruction: slow pace said stronger; sim: the pickup hello is not delayed by the thinker's pause | realistic | gemini-4-live | 1.24 | 0 | 0 | 1.2 / 1.38 | 3.1 | 16 / 16 | yes (want yes) | speaks 3.1 words/s |
| 13:39 | instruction: slow pace said stronger; sim: the pickup hello is not delayed by the thinker's pause | silence | gemini-4-live | 1.54 | 0 | 0 | - | 3.2 | 11 / 11 | could_not_reach (want could_not_reach) | speaks 3.2 words/s |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | quick_yes | gemini-4-live | 1.78 | 0 | 0 | 1.2 / 1.26 | 3.0 | 16 / 16 | yes (want yes) | clean |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | slow_thinker | gemini-4-live | 1.68 | 1 | 1 | 1.0 / 1.26 | 3.0 | 12 / 12 | yes (want yes) | spoke over the owner 1x; cut its own sentence |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | talks_over | gemini-4-live | 1.7 | 0 | 0 | 1.19 / 1.22 | 3.0 | 16 / 16 | yes (want yes) | clean |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | other_time | gemini-4-live | 1.5 | 0 | 1 | 1.22 / 1.36 | 3.1 | 16 / 16 | other_time 2026-12-04T11:00 (want other_time) | cut its own sentence; speaks 3.1 words/s |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | rambling | gemini-4-live | 1.6 | 0 | 0 | 1.22 / 1.9 | 2.6 | 16 / 16 | yes (want yes) | clean |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | silence | gemini-4-live | 1.54 | 0 | 0 | - | 2.0 | 5 / 9 | could_not_reach (want could_not_reach) | clean |
| 13:41 | audio leaves in 20 ms frames at real time (120 ms lead); room gate while the assistant speaks (1200); start sensitivity low | realistic | gemini-4-live | 1.52 | 0 | 0 | 1.12 / 1.24 | 2.7 | 10 / 10 | yes (want yes) | clean |

## The one real call, 13:42 UTC (15:42 Finnish time)

`POST /call` for a test booking on `door-demo-business`, to OWNER_TEST_PHONE, through Twilio (8 kHz mu-law).
Model that answered: gemini-4-live, thinking low. The owner picked up and hung up after 20 seconds.

| measure | value |
|---|---|
| first audio after pickup | 1.27 s (waited 0.39 s for the owner's hello to end) |
| replies after the owner's last word | 0.95 s and 0.83 s |
| spoke over the owner / cut its own sentence | 0 / 0 |
| outbound audio | 506 frames of 20 ms, sent at real time, at most 120 ms ahead |
| holes in the outbound audio | 2, worst 55 ms (42 and 55 ms, both after the last word of a sentence) |
| room sound not passed on while the assistant spoke | 9.2 s (owner's level: mean 391 to 475, peak 8728; gate 1200) |
| pace | 3.5 words per second on the model's own audio (target 2.2 to 2.8): too fast |
| opening | 16 words, 0 facts |
| recorded | nothing: the owner hung up before an answer, the booking ended refused |

What was said: "Hi, I'm an AI assistant calling for a customer. Could I make a booking with you?" / "Of
course." / "I would like to book a leak repair, please." / "What, sorry?" / "I need to book a leak repair,
please." Then the owner hung up.

Open after this call: the pace. The instruction says slow and calm, and the model still speaks at 3.0 to 3.5
words per second. The audio path is not the cause: the pace is measured on the model's audio before any
conversion, and the wire carries it at real time.
| 13:49 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | quick_yes | gemini-4-live | 1.74 | 0 | 0 | 1.2 / 2.3 | 2.8 | 10 / 10 | yes (want yes) | clean |
| 13:50 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | slow_thinker | gemini-4-live | 2.22 | 2 | 1 | 1.06 / 1.16 | 2.7 | 10 / 10 | could_not_reach (want yes) | recorded could_not_reach, expected yes; spoke over the owner 2x; cut its own sentence |
| 13:49 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | talks_over | gemini-4-live | 1.8 | 0 | 0 | 1.16 / 1.46 | 2.9 | 16 / 16 | yes (want yes) | clean |
| 13:49 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | other_time | gemini-4-live | 1.84 | 0 | 0 | 1.38 / 1.42 | 2.4 | 5 / 11 | other_time 2026-12-04T11:00 (want other_time) | clean |
| 13:50 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | rambling | gemini-4-live | 1.9 | 0 | 0 | 1.13 / 1.18 | 2.9 | 14 / 14 | yes (want yes) | clean |
| 13:49 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | silence | gemini-4-live | 1.52 | 0 | 0 | - | 3.2 | 12 / 12 | could_not_reach (want could_not_reach) | speaks 3.2 words/s |
| 13:50 | voice Vindemiatrix instead of Aoede (measured slower: 2.3 to 2.5 words/s against 2.9 to 3.0) | realistic | gemini-4-live | 1.5 | 0 | 1 | 1.18 / 1.54 | 2.6 | 10 / 10 | yes (want yes) | cut its own sentence |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | quick_yes | gemini-4-live | 1.44 | 0 | 1 | 1.14 / 1.5 | 2.8 | 13 / 13 | yes (want yes) | cut its own sentence |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | slow_thinker | gemini-4-live | 1.7 | 1 | 1 | 1.12 / 1.38 | 2.8 | 12 / 12 | yes (want yes) | spoke over the owner 1x; cut its own sentence |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | talks_over | gemini-4-live | 1.62 | 0 | 0 | 1.09 / 1.24 | 2.8 | 13 / 13 | yes (want yes) | clean |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | other_time | gemini-4-live | 1.7 | 0 | 0 | 1.13 / 1.16 | 3.1 | 16 / 16 | other_time 2026-12-04T11:00 (want other_time) | speaks 3.1 words/s |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | rambling | gemini-4-live | 1.88 | 0 | 0 | 1.11 / 1.18 | 2.8 | 12 / 12 | yes (want yes) | clean |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | silence | gemini-4-live | 1.74 | 0 | 0 | - | 2.9 | 16 / 16 | could_not_reach (want could_not_reach) | clean |
| 13:52 | opening always says AI assistant; filler before the goodbye taken off the line; a yes that lands during the thinking hold waits 1.5 s instead of being refused | realistic | gemini-4-live | 1.24 | 0 | 0 | 1.18 / 1.34 | 2.9 | 13 / 13 | yes (want yes) | clean |

## From 14:50 UTC: the direct call (the project owner's final word) and a male voice

The opening now carries the whole request: "Hi, this is FindLand calling. I'd like to book ... Can you confirm
that?". On yes: "Perfect, thank you. Goodbye." Voice Iapetus, the slowest of five male voices tried on the test
copy (two short calls each, words per second): Charon 3.3 and 3.1, Algieba 2.7 and 3.0, Umbriel 3.0 and 3.0,
Achird 3.0 and 2.7, Iapetus 2.5 and 2.7. The model accepted all five. Audio and turn-taking settings unchanged.
Limits in this table from here: pace under 2.9 words/s, opening and longest turn up to 40 words.

| time (UTC) | change | owner | model | first audio s | spoke over | cut own | gap s | words/s | opening / longest | recorded | verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 14:48 | direct opening with the whole request, voice Iapetus (test copy) | quick_yes | gemini-4-live | 1.88 | 0 | 0 | 0.98 / 1.38 | 2.5 | 30 / 30 | yes (want yes) | clean |
| 14:49 | direct opening with the whole request, voice Iapetus (test copy) | slow_thinker | gemini-4-live | 2.02 | 0 | 2 | 0.92 / 1.22 | 2.3 | 30 / 30 | could_not_reach (want yes) | recorded could_not_reach, expected yes; cut its own sentence |
| 14:49 | direct opening with the whole request, voice Iapetus (test copy) | talks_over | gemini-4-live | 1.8 | 0 | 1 | 1.18 / 1.34 | 2.2 | 17 / 17 | yes (want yes) | clean |
| 14:49 | direct opening with the whole request, voice Iapetus (test copy) | other_time | gemini-4-live | 1.76 | 0 | 1 | 2.75 / 4.92 | 2.4 | 30 / 30 | other_time 2026-12-04T11:00 (want other_time) | cut its own sentence; slow replies (median 2.75s, worst 4.92s) |
| 14:48 | direct opening with the whole request, voice Iapetus (test copy) | rambling | gemini-4-live | 2.14 | 0 | 0 | 0.89 / 1.18 | 2.3 | 30 / 30 | yes (want yes) | clean |
| 14:49 | direct opening with the whole request, voice Iapetus (test copy) | silence | gemini-4-live | 1.54 | 0 | 0 | - | 2.6 | 30 / 30 | could_not_reach (want could_not_reach) | clean |
| 14:48 | direct opening with the whole request, voice Iapetus (test copy) | realistic | gemini-4-live | 1.38 | 0 | 0 | 0.93 / 1.12 | 2.4 | 30 / 30 | yes (want yes) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | quick_yes | gemini-4-live | 1.52 | 0 | 0 | 0.82 / 1.28 | 2.6 | 30 / 30 | yes (want yes) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | slow_thinker | gemini-4-live | 1.84 | 2 | 0 | 0.73 / 1.08 | 2.6 | 30 / 30 | yes (want yes) | spoke over the owner 2x |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | talks_over | gemini-4-live | 1.84 | 0 | 1 | 1.14 / 1.5 | 2.6 | 21 / 21 | yes (want yes) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | other_time | gemini-4-live | 1.56 | 0 | 0 | 0.84 / 1.3 | 2.7 | 30 / 30 | other_time 2026-12-04T11:00 (want other_time) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | rambling | gemini-4-live | 1.74 | 0 | 0 | 0.8 / 1.26 | 2.4 | 30 / 30 | yes (want yes) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | silence | gemini-4-live | 1.52 | 0 | 0 | - | 2.7 | 30 / 30 | could_not_reach (want could_not_reach) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | realistic | gemini-4-live | 1.32 | 0 | 0 | 0.98 / 1.1 | 2.5 | 30 / 30 | yes (want yes) | clean |
| 14:50 | direct opening with the whole request, voice Iapetus; a refused record_answer is tried again (test copy) | slow_thinker | gemini-4-live | 1.3 | 1 | 0 | 0.8 / 1.24 | 2.6 | 5 / 25 | could_not_reach (want yes) | recorded could_not_reach, expected yes; spoke over the owner 1x |
| 15:39 | pace words out of the instruction: natural, brisk conversational pace (test copy) | quick_yes | gemini-4-live | 1.66 | 0 | 0 | 1.14 / 4.86 | 2.6 | 28 / 28 | yes (want yes) | slow replies (median 1.14s, worst 4.86s) |
| 15:39 | pace words out of the instruction: natural, brisk conversational pace (test copy) | slow_thinker | gemini-4-live | 1.68 | 1 | 0 | 0.88 / 1.4 | 2.6 | 30 / 30 | yes (want yes) | spoke over the owner 1x |
| 15:38 | pace words out of the instruction: natural, brisk conversational pace (test copy) | talks_over | gemini-4-live | 1.56 | 0 | 1 | 1.18 / 1.54 | 3.0 | 22 / 22 | yes (want yes) | clean |
| 15:38 | pace words out of the instruction: natural, brisk conversational pace (test copy) | other_time | gemini-4-live | 1.44 | 0 | 0 | 0.8 / 1.24 | 3.0 | 30 / 30 | other_time 2026-12-04T11:00 (want other_time) | clean |
| 15:39 | pace words out of the instruction: natural, brisk conversational pace (test copy) | rambling | gemini-4-live | 1.76 | 0 | 0 | 0.75 / 1.14 | 2.7 | 30 / 30 | yes (want yes) | clean |
| 15:39 | pace words out of the instruction: natural, brisk conversational pace (test copy) | silence | gemini-4-live | 1.54 | 0 | 0 | - | 2.9 | 30 / 30 | could_not_reach (want could_not_reach) | clean |
| 15:39 | pace words out of the instruction: natural, brisk conversational pace (test copy) | realistic | gemini-4-live | 1.48 | 0 | 2 | 1.26 / 19.28 | 2.6 | 30 / 30 | yes (want yes) | cut its own sentence; slow replies (median 1.26s, worst 19.28s); 1 hang(s) |

17:05 to 17:08 Finnish time, pace only (test copies, not all in the table): brisk wording with Iapetus 2.5 to
3.0 words/s over 11 calls; with Charon 3.0, 3.0, 3.1, 3.2, 3.4 over 5 calls, all clean. Two copies run at the
same moment gave wrong pace figures (0.5 to 0.7) for 3 calls; those are left out. Limit from here: over 3.4 fails.
