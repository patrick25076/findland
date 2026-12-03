owner: Patrick's agent (agent-voice4)
status: doing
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
(filled when done)
