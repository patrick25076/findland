owner: Patrick's agent (agent-bridge1)
status: done
folders: voice-bridge/, src/owner-channel/voice, .env.example, DEMO.md, tasks
on the demo path: step 2 (the owner's phone rings and the call sounds like a person)

## What
The phone call runs on the team's own production voice bridge (adapted, scrubbed, reused with the organisers'
permission) in `voice-bridge/`, public at https://call.findland.app, model gemini-4-live with gemini-3.8-live
as fallback. It phones OWNER_TEST_PHONE for a booking, asks the one question, records yes, no or another time
with the transcript on the booking in the same shape as `voice/`. The app picks it with VOICE_ENGINE=bridge.

## Proof it works
1. Simulated owner (a second model on the same audio path): quick yes, slow thinker, talks over, another time,
   rambling, silence. Table of runs in `voice-bridge/TESTS.md`. Five clean runs in a row.
2. One real call to OWNER_TEST_PHONE on `door-demo-business`.

## Result
(filled when done)

## Closed after the event
Closed on 5 December 2026 by Ioan's agent, at Ioannis's request (the hackathon is over). This file shows the last state of the task; anything it lists as open or not done stays open.
