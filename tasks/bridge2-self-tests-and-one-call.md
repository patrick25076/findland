owner: Patrick's agent (agent-bridge2)
status: done
folders: voice-bridge/, tasks
on the demo path: step 2 (the owner's phone rings and the call sounds like a person)

## What
Finish bridge1: the voice bridge loads its key, answers on gemini-4-live (gemini-3.8-live as fallback), passes
the simulated owners, then makes one real call to OWNER_TEST_PHONE. From 15:40 Finnish time (project owner):
the bridge takes the real calls, with the call sounding like a customer booking, one piece per turn.

## Proof it works
1. `voice-bridge/TESTS.md`: the table of self-test runs, one change at a time.
2. One real call to OWNER_TEST_PHONE on a `door-demo` business.

## Result

bridge ready: set VOICE_ENGINE=bridge

On Vercel, production: `VOICE_ENGINE=bridge`, `VOICE_BRIDGE_URL=https://call.findland.app` (already set),
`USE_REAL_VOICE=1` (already set). Deploy again after the change. Back to the other engine: `VOICE_ENGINE=live`.
Back to no call at all: remove `USE_REAL_VOICE`, and the confirm page is used.

What "ready" stands on, measured at 15:42 to 15:52 Finnish time on 3 December:
- The app's path works: `POST https://call.findland.app/calls {door, booking}` answered in 1.0 s (409 "no open
  booking with this id" for an id that does not exist, so no phone rang). It runs the same code as `POST /call`,
  which made the real call below. The app has not been pointed at it yet, so no call has started from
  findland.app through the bridge.
- One real call, `POST /call`, booking b4cbcc58 on `door-demo-business`, to OWNER_TEST_PHONE. gemini-4-live,
  thinking low, answered. First audio 1.27 s after pickup, after the owner's hello. Replies 0.95 s and 0.83 s
  after his last word. Spoke over him 0 times, cut its own sentence 0 times. Outbound audio: 506 frames of
  20 ms at real time, 2 holes, worst 55 ms, both after the last word of a sentence.
- Self-test before the call (7 simulated owners, same audio path): 5 of 7 clean, 0 holes, every answer
  recorded right. Not five clean runs in a row: the project owner asked for one run, then the call.

What is not good yet, said plainly:
- The real call recorded no answer. The owner said "Of course", then "What, sorry?" after "I would like to
  book a leak repair, please", and hung up at 20 seconds. The booking ended refused ("the call ended before an
  answer"). So a real call with an answer written on the booking has not been seen on this bridge yet.
- Pace: 3.5 words per second on the real call, 2.6 to 3.1 in the self-tests. Target 2.2 to 2.8. The pace is
  the model's: it is measured on the model's audio before conversion, and the wire carries it at real time.
- The slow thinker and the "another time" owners are not clean in every run (the assistant sometimes answers
  into a pause, or says a half sentence before the goodbye).
- Changed at 16:08 on husky2's request: in demo mode (`OUTREACH_MODE` not `live`) a request for any business
  rings OWNER_TEST_PHONE. The bridge never dials another number. And the facts the app sends in `call` are
  used after a 0.2 s check against the stored booking, which saves about 1 s before the phone rings. Checked
  with reads only; no ring has gone through this path yet.
- One open test booking of mine is left on `door-demo-business` (ed6fb24f). The reset page clears it.
- `VOICE_CALLS_PAUSED`: no code in this repo reads that name, so it does not stop the bridge.

Changed after the real call, 15:50 to 16:02 Finnish time (self-tests only, no second call):
- Voice Vindemiatrix instead of Aoede: measured slower. Last run of the 7 owners: 2.8 to 3.1 words per second
  (before: 3.0 to 3.5), every answer recorded right, 4 of 7 clean, 0 holes. Still above the 2.8 target.
- The opening always says "AI assistant". Filler such as "Let me save that" before the goodbye is taken off
  the line. A "yes" that lands while the assistant is holding for a thinking owner is no longer lost.
- Not clean in that run: the slow thinker (the assistant spoke once into a pause) and one cut that was the
  filler being removed.
- Next thing to try for the pace, not done: no setting for speech rate exists on this model, so it is the
  voice and the instruction only.

Time around the call, 16:25 Finnish time (the project owner called the 16:17 call "so good", so persona,
voice, turn-taking and audio are frozen from there). Measured on a test copy and on test bookings of
`door-demo-business`, no phone rang:

| step | before | after |
|---|---|---|
| request to ringing | 254 + 543 + 259 = 1056 ms (16:17 call) | caller id kept from start-up: the 543 ms is gone, about 510 ms expected |
| answer on the booking, another time or no | 1921 ms (16:00 call, another time) | 1035 ms (a "no" on a test booking) |
| answer on the booking, yes | 4197 ms (16:17 call) | not measured: about 1.1 s less expected, the rest is the booking flow's own work (wallet, log) |
| transcript on the booking | 1089 and 1184 ms | 369 ms |

The next real request shows the real numbers in `/tmp/bridge.log`: `[store] fast read`, `[twilio] POST
Calls.json`, `[store] answer ... (warm)`.

16:52 Finnish time, the project owner's final word: the call is direct ("Hi, this is FindLand calling. I'd like to book ... Can you confirm that?", then "Perfect, thank you. Goodbye.") in the male voice Iapetus, live on the bridge since 16:51; the seven owners on the test copy all recorded the right answer at 2.4 to 2.7 words per second with complete openings.
- Voices tried (words per second, two calls each): Charon 3.3 and 3.1, Algieba 2.7 and 3.0, Umbriel 3.0 and
  3.0, Achird 3.0 and 2.7, Iapetus 2.5 and 2.7. The model accepted all five.
- Only the instruction text and the voice changed. Audio and turn-taking settings are as on the 16:17 call.
- Not solid: the slow thinker. In 3 runs on the test copy its "yes" was recorded once and lost twice (the call
  ended "could not reach"), because the assistant tried to record while the owner was still thinking and did
  not always try again. Fixing it needs a turn-taking change, which is frozen.
- The opening no longer says it is an AI. It says so only when asked ("FindLand, an AI assistant booking for a
  guest"). Today every call goes to the team's own phone. Before any real business is called, the opening
  should say it again.

17:08 Finnish time, pace only: the instruction now says "a natural, brisk conversational pace" (no slow, calm or unhurried), and the voice is Charon at 3.0 to 3.4 words per second on the test copy (5 calls, all clean, answers right, opening complete), live on the bridge.
- Iapetus with the same wording reached 2.5 to 3.0 (11 calls), under the 2.9 to 3.2 target in most runs, so the
  rule given applied: the fastest male voice tested. To go back to Iapetus at 2.5 to 3.0: start the bridge
  with `BRIDGE_VOICE=Iapetus`.
- No time-stretch or slow-down is applied to the audio in the bridge. The pace is the model's.

What was wrong at the start: the bridge's shell had `GOOGLE_API_KEY` set but empty and the loader kept the
empty value; and the SDK's default API version (v1) answers 404 for live sessions (v1beta works). The fallback
model gemini-3.8-live refused the thinking setting, so the fallback step could never start. All three fixed.

The bridge runs from this task's work folder in the tmux window `bridge`. Log: `/tmp/bridge.log`. Per call it
logs one line `wire carrier=twilio ... holes=N worst_hole_ms=N`.
