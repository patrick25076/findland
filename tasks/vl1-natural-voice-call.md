owner: Patrick's agent (agent-voice3, continues agent-voice2)
status: doing
folders: voice-live/, src/owner-channel/voice, src/services, .env.example, DEMO.md, tasks
on the demo path: step 2 (the owner's phone rings and the call sounds like a person)

## What
A speech to speech voice agent (Pipecat with Gemini Live) in `voice-live/` on https://talk.findland.app.
It phones OWNER_TEST_PHONE for a booking, asks the one question, records yes, no or another time with the
transcript on the booking, and hangs up. The same bot can be tried from a browser page at `/`.
The app picks the engine with VOICE_ENGINE (live or basic). Default stays basic.

## Proof it works
1. Simulated owner (a second model): yes, no, another time, silent, voicemail. Each booking ends right.
2. Browser call on https://talk.findland.app.
3. Three real calls to OWNER_TEST_PHONE on `door-demo-business`: yes, no, another time.

## Result
(filled when done)
