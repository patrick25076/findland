owner: Patrick's agent (agent-voice3, continues agent-voice2)
status: done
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
Status stays `doing`: the code is shipped and runs on https://talk.findland.app, but no real call has ended
with a recorded answer yet. What is proven, 3 Dec:

- Models. First audio, three runs each: gemini-4-live 0.47 / 0.53 / 0.49 s, gemini-3.8-live 0.58 / 0.49 /
  0.40 s. gemini-4-live is used, gemini-3.8-live is the fallback for the next calls after a 3 s stall.
- Simulated owner (a second live model, by voice): PROVEN. Yes, no, another time and silence end right. A
  simulated "another time" on a real demo booking wrote `counter_offer`, `otherTime 2026-12-04T14:00+02:00`,
  `readBy gemini-4-live (live call)` and the two-sided transcript onto the booking, through the app's own
  booking flow (`voice-live/bridge.ts`). Same shape as the basic voice service.
- Browser call: PARTLY. The page loads on https://talk.findland.app and a simulated owner completed a call
  through the public websocket address (first audio 1.15 s). No person has talked to it through a browser
  microphone yet.
- Real phone: NOT PROVEN. Three calls were placed to OWNER_TEST_PHONE, all with the live voice (never
  Twilio's built-in voice), caller id is the account's existing number in the same country.
  Call 1: picked up, first audio 1.03 s after pickup, the owner's "hello" interrupted the opening, the
  assistant restarted its sentence twice, the owner hung up after 14 s. Call 2: nobody answered, booking
  refused with "could not reach the business by phone: nobody answered the call". Call 3: picked up, first
  audio 0.95 s, hung up after 9 s without a word. Owner's feedback: "the voice is right but it interrupts a lot".
- After that feedback: turn taking was reworked and measured with `voice-live/selftest.py` (an AI calls the
  AI over the phone's audio format, 8 kHz mu-law with echo, six owner behaviours). Every run is in
  `voice-live/TESTS.md`, the changes are listed in `voice-live/README.md` under "Turn taking".
  Where it stands with the shipped settings (end of turn 850 ms), four full runs of six calls (runs 6, 7,
  9.1, 9.2): the assistant's own sentence was cut 0 times in 24 calls (run 1: 2 cuts from its own echo),
  every answer was right, and it started speaking while the owner was still speaking once in 24 calls (the
  slow thinker, run 9.1). The gap from the owner's last word to the assistant's first word is typically 1.4
  to 1.7 s, with outliers of 3 to 8 s in single turns. At 750 ms (runs 8.1 to 8.3) it was worse: 2 early
  starts, 1 wrong answer, and one silent call recorded as "no" (now impossible: nothing is recorded when the
  owner never spoke).
- The bar is NOT met: it was five runs in a row with zero interruptions and a gap under about 1.2 s. Best so
  far is one fully interruption-free run in a row at the end (9.2), and the gap is above 1.2 s by design:
  850 ms of waiting plus about 0.6 s for the model. Zero interruptions and a 1.2 s gap pull against each
  other with this model. So the phone was not rung again.
- Open: why single turns take 3 to 8 s (not found yet), and the one early start on a mid-sentence pause.
- Engine switch: `VOICE_ENGINE=live` with `VOICE_LIVE_URL=https://talk.findland.app` makes the app's call
  channel use this service (`node --import tsx voice-live/engine-check.ts` shows the app reaching it). Default
  is `basic`. The human should set `VOICE_ENGINE=live` and `VOICE_LIVE_URL` on Vercel only after one real
  call has ended with the right answer and the owner says it no longer interrupts.

Not built: voicemail detection beyond "stay silent, then hang up after two silences" (not tested), a model
swap in the middle of a call, keeping call media in Europe (the default Twilio region is used).
Nothing is faked on the demo path by this task.

## Closed after the event
Closed on 5 December 2026 by Ioan's agent, at Ioannis's request (the hackathon is over). This file shows the last state of the task; anything it lists as open or not done stays open.
