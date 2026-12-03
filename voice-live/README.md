# Live voice call (task vl1)

The owner's phone rings and an AI assistant asks one question, in a natural voice, and passes the answer on.
One speech to speech model hears and speaks (Gemini Live through Pipecat). No text-to-speech voice.

Public address: https://talk.findland.app (Caddy in front of port 8788, websockets pass through).

Adapted from the team's earlier voice experiments, with permission: the starting point was a small Pipecat
bot on Gemini Live with a Twilio media stream leg and a browser leg. The persona, the script, the tool, the
timers, the store bridge and the pages were written during the event.

## What it does

- `GET /` is a call page for the browser. "Answer call" and talk. Add `?booking=<id>` to answer for a real
  open booking; without it the call is a practice call and nothing is saved.
- `POST /call {"bookingId": "..."}` phones `OWNER_TEST_PHONE` (the project owner's own mobile, never another
  number) through Twilio and connects the call's audio to `wss://talk.findland.app/ws`.
  `POST /calls {door, booking}` is the same thing in the shape the app's call channel sends.
- The assistant says it is an AI in the first sentence, names the business, asks the one question, repeats
  the time back, and calls one tool, `record_answer(answer: yes | no | other_time, other_time?)`.
  The tool records once per call and once per booking. Then it says goodbye and hangs up.
- The answer and the two-sided transcript go onto the booking through `bridge.ts`, which runs the app's own
  booking flow and store. The shape is the same as the basic voice service writes (`voice/server.ts`):
  `ownerAnswer { kind, otherTime?, said, readBy }` and `transcript` with `Agent:` and `Owner:` lines.
- Silence: 6 seconds after the assistant's audio has finished playing it asks "Are you still there?" once.
  After the second silence it says goodbye and hangs up. A phone call that ends with no answer marks the
  booking refused with "could not reach the business by phone". It never loops.
- Guards on the phone leg: only an open booking on a demo business (`door-demo...`), one call at a time,
  15 seconds between calls, 25 seconds of ringing, 120 seconds per call.
- Twilio: this service creates outbound calls and ends its own call. It reads the account's numbers to pick
  a caller id in the owner's country. It never buys a number and never changes a number's settings.

## Run it on the cloud machine

```
tmux new-window -d -t hack -n talk -c "$PWD/voice-live" "$PWD/voice-live/run.sh"
```

`run.sh` starts `uv run python server.py`, restarts it 2 seconds after any exit and logs to `/tmp/talk.log`.
Restart after a code change: `pkill -f "[p]ython server.py"`. Check: `curl localhost:8788/health`.
Needs in `.env.local`: `GOOGLE_API_KEY`, the store keys, and for the phone `TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN`, `OWNER_TEST_PHONE` (optional `TWILIO_FROM_NUMBER` as fallback caller id).

## Model

First choice `gemini-4-live` (thinking level low), fallback `gemini-3.8-live`. If a call gets no first audio
within 3 seconds, the next calls for 10 minutes use the fallback. A swap in the middle of a call is not built.

First-audio time, measured 3 Dec with `uv run python measure.py` (time from sending the first text to the
first audio bytes, three runs each):

| Model | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| gemini-4-live | 0.47 s | 0.53 s | 0.49 s |
| gemini-3.8-live | 0.58 s | 0.49 s | 0.40 s |

In a full call (connect, start the pipeline, first audio out of the service) the simulated calls measured
1.05 to 1.24 seconds after pickup.

Pipecat 1.8.1 does not know `gemini-4-live` by name, so `LiveLLM` in `server.py` tells it to start turns the
way it does for the 3.x live models.

## Test without a phone

`uv run python sim.py yes|no|other|silence [bookingId]` plays the owner with a second live model, by voice,
over the browser leg. The result is the `call done` line in `/tmp/talk.log` (answer, first-audio time,
transcript). `SIM_URL=wss://talk.findland.app/browser` runs the same test through the public address.

A booking to test on, made without ringing anything, and what a call wrote onto it:

```
node --env-file-if-exists=.env.local --import tsx voice-live/prove.ts new "label"
node --env-file-if-exists=.env.local --import tsx voice-live/prove.ts check <bookingId>
```

## Credits

Pipecat (BSD 2-Clause), google-genai, FastAPI, soxr.
