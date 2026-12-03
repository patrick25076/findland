# Voice bridge

The phone call for a booking request. An AI assistant phones the business, says in its first sentence that it
is an AI assistant calling through Findland for a customer, asks one question, and records yes, no or another
time on the booking with the transcript of both sides. One speech to speech model (Gemini Live) hears and
speaks. Public address: https://call.findland.app

## Where this code comes from

This bridge is adapted from the team's own earlier production voice work, reused with the organisers'
permission. It is the only part of the repo that existed before the event. The copy was reduced to what one
call needs and every comment and note from the earlier work was removed.

Kept from the earlier work (`src/voicelab/`):
- `audio.py`: mu-law codec and the resampler between the phone's 8 kHz and the model's 16 and 24 kHz.
- `carrier/`: the Twilio media stream leg and the browser leg (used by the self-test).
- `lanes/direct.py`: the Gemini Live session.
- `bridge/session.py`: the two audio pumps, barge-in, the energy gate, the playout clock, the silence rule.
- `bridge/ladder.py`: the model fallback. `bridge/spec.py`, `bridge/runtime.py`, `tools/`: how a call is set up.
- `harness/scorecard.py`, `trace.py`, `watchdog.py`: what is measured on every call.

Changed today, 3 December:
- Model `gemini-4-live` with thinking set to low, `gemini-3.8-live` as the fallback step.
- New persona (`src/voicelab/findland.py`): the assistant that phones a business for a customer.
- One tool, `record_answer(answer, other_time?)`, recorded once per call, written to the booking through the
  app's own booking flow (`store.ts`), so the app sees the same shape as from `voice/` and `voice-live/`.
- New small app (`src/voicelab/bridge/app.py`): `POST /call {bookingId}`, the Twilio leg, `/health`.
- New self-test (`harness/simulate.py`, `harness/callers.py`): an AI owner answers the assistant's call.
- Removed: every other carrier and model lane, all earlier personas, tests, pages and deploy files.

Changed later on 3 December (task bridge2):
- The key loads: a variable that is set but empty in the shell now counts as missing, and the live API version
  is v1beta (the SDK default v1 answers 404 for live sessions). Only gemini-4-live gets the thinking level:
  gemini-3.8-live refuses it.
- The call sounds like a customer booking: one short opening sentence with no details, then what, when, how
  many and the name one piece per turn. No fixed sentences.
- The person who picks up speaks first: the opening waits for the end of their "hello?", or 1.5 s of nothing.
- Audio leaves in 20 ms frames at the speed it is heard, at most 120 ms ahead (`BRIDGE_WIRE_LEAD_MS`). Each
  call logs its holes: `wire carrier=twilio ... holes=2 worst_hole_ms=55`.
- Noisy room: while the assistant speaks, sound under `BRIDGE_BARGE_RMS` (1200) is not passed to the model, so
  the room cannot interrupt it. The model's start-of-speech sensitivity is low.
- From 16:52: the call is direct. The opening carries the whole request ("Hi, this is FindLand calling. I'd
  like to book ... Can you confirm that?"), and the voice is `Iapetus` (`BRIDGE_VOICE`), the slowest of five
  male voices measured. This replaces the piece-by-piece opening described above.
- From 17:08: a natural, brisk pace in the instruction and voice `Charon` (3.0 to 3.4 words per second
  measured; `Iapetus` reached 2.5 to 3.0 with the same wording).
- Before that: voice `Vindemiatrix`, measured slower than the first choice. Filler such as "Let me save
  that" before the goodbye is taken off the line.
- "Hmm, let me check" holds the assistant's reply until a real answer comes. After the answer is recorded and
  the goodbye is said, nothing more is played and the call ends.

## Run it

```
tmux new-window -d -t hack -n bridge -c "$PWD/voice-bridge" "$PWD/voice-bridge/run.sh"
```

Port 8789, log in `/tmp/bridge.log`. Check: https://call.findland.app/health. Restart after a code change:
`pkill -f voicelab.bridge.app` (the loop starts the new code).

Needs in `.env.local`: `GOOGLE_API_KEY`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN`, `OWNER_TEST_PHONE`.

## The phone call

`POST /call {"bookingId": "..."}` (the app sends `POST /calls {door, booking}`, same thing).
- Rings `OWNER_TEST_PHONE` only, whatever number the business has. Never a Finnish number.
- Only for an open booking, one call at a time, one call per booking. In demo mode (`OUTREACH_MODE` not
  `live`) any business's request rings OWNER_TEST_PHONE. In live mode only demo businesses (`door-demo...`).
- The caller id is looked up once at start-up and kept (refreshed in the background after 10 minutes), so a
  call start is one booking read plus the request to Twilio.
- The owner's answer is written the moment `record_answer` fires, through a store script that stays up
  (`store.ts serve`), with no read or transcript write before it. The transcript follows after the call.
  `BRIDGE_WARM_STORE=0` goes back to one new process per write.
- The app may send the call's facts in the body (`call`). They are used only when the stored booking is open
  and says the same (one 0.2 s read); otherwise the booking is read the slow way (1.2 s).
- The caller id is a voice number the Twilio account already has (read from the account, nothing is changed).
- The only things asked of Twilio: list the account's numbers, create one outbound call.
- Nobody answers in 25 seconds, silence, or a voicemail: the booking ends refused with "could not reach".

Turn it on in the app: on Vercel set `VOICE_ENGINE=bridge` and `VOICE_BRIDGE_URL=https://call.findland.app`
(`USE_REAL_VOICE=1` must be set too, as for the other engines).

## Self-test

```
cd voice-bridge && uv run python -m voicelab.harness.simulate all --note "what changed"
```

A second model plays the business owner over the same audio path: quick yes, slow thinker with pauses, talks
over the assistant, offers another time, long rambling answer, silence. Each run adds a row to `TESTS.md`.
A self-test call writes nothing to the store.
