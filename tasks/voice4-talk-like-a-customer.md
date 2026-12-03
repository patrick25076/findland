owner: Patrick's agent (agent-voice4)
status: done
folders: voice-live/, tasks
on the demo path: step 2 (the owner's phone rings and the call sounds like a person)

## What
The owner took a real call and said it talks too fast, recites everything at once and is not a conversation.
The live voice now phones like a customer booking for a friend: one short sentence per turn, one fact at a
time, slow calm pace, the guest's name when the booking has one. The speech rate is measured, not guessed.

## Proof it works
`cd voice-live && uv run python selftest.py "<label>"` prints one row per simulated call with: words in the
opening, facts in the opening (target 0), longest turn in words (target under 15), words per second (target
2.2 to 2.8), interruptions and whether the right answer was recorded. Then one real call to OWNER_TEST_PHONE
for a booking on door-demo-aurora.

## Result
Shipped and running on https://talk.findland.app (talk window, from this worktree) since about 16:05 Finnish
time, 3 Dec. READY for a real call as the fallback engine. The owner's phone was NOT rung: the instruction
changed mid-task to ring only if the other engine's call fails, and nobody said it failed.

What changed (all in `voice-live/`):
- `instruction()` rewritten to the spec: customer on the phone, one short sentence per turn, one fact per
  turn as the person asks, no fixed opening, nothing recited. The guest's name comes from the booking
  (`bridge.ts get` now returns `guestName`; test labels are not spoken).
- It waits up to 1.5 s for the person's hello and until they have finished it, then opens.
- Speed, measured: the model spoke 2.9 to 3.1 words a second on the line (3.1 to 3.5 on a long sentence) and
  ignored "speak slowly" in three wordings. The sample-rate path was right (24 kHz to 8 kHz mu-law, same
  seconds in and out, pitch right). Fix: speech is slowed 1.22 times with the pitch kept.
- Stumbling, found: audio left for the phone in 137 ms lumps with bursts (1.5 s of audio in 0.4 s), and
  130 to 240 ms holes inside turns. Fix: a playout clock, one 20 ms frame every 20 ms, 200 ms start buffer,
  emptied on interruption. The call also ends only after the phone has played the goodbye.
- Loud hall: speech must be 2.2 times the room's noise level, and room noise between words goes to the model
  as silence.
- `selftest.py`: nine owners, with the realistic one ("Yes?", "Sure, what do you need?", "For when?", "How
  many?", "What name?") and the same one in a loud hall. New columns per call: opening words, opening facts,
  longest turn, words per second, holes, bursts, odd frames.

Last full run (v4.8 in `voice-live/TESTS.md`, 9 calls on the live service):
- right answer 9 of 9. Facts in the opening 0 in 9. Opening 13 or 14 words (15 once).
- longest turn 15 words or fewer (target under 15: one call had a 15 word opening).
- words per second 1.4 to 2.6 (target 2.2 to 2.8). Values under 2.2 are calls where the transcript lost words
  of the opening, so the count is low; the calls with a full transcript are 2.2 to 2.6.
- holes over 120 ms: 0 in 9. Frames that are not 20 ms: 0. The assistant's sentence cut: 0.
- gap from the owner's last word to the assistant: 1.5 to 1.7 s on average.
- NOT clean in one way: with the owner who stops for 0.7 s in the middle of a sentence, the assistant started
  talking in the pause once (v4.8) or twice (v4.7). The answer was still right. Open.

Not checked: nobody has listened to the slowed audio. It was checked on test signals (pitch 181.8 Hz in and
out, no clicks, no flutter) and the simulated owners understood every call. Recordings of the v4.8 calls as the
phone hears them are on the cloud machine in the agent's scratch folder (`call-*.wav`), not in the repo.
Nothing is faked on the demo path by this task.
