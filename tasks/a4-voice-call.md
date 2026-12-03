owner: Patrick's agent (a4)
status: done
folders: voice/, src/owner-channel/voice
on the demo path: step 2 (showpiece). Hard stop 13:30.

## What
A voice agent that phones the owner of a claimed door and asks one thing: can you take this booking. First
sentence says it is an AI assistant calling for the business's booking door. It ends with a structured
answer: yes, no, or another time (which one). The call transcript is saved on the booking. It implements the
OwnerChannel interface, so the flow does not know whether a page or a call was used.
Runs as a small service on the cloud machine behind a public address (`cloudflared`). Calls go only to a
teammate's phone, not a Finnish number.

## Proof it works
By 13:30: the agent talks in a browser tab and returns the structured answer for yes, no and "can you do 11
instead". After that: one real call to a teammate's phone ends with the booking confirmed in the app.
If the 13:30 proof fails, stop and keep the confirm page as the path.

## Result
Shipped voice/ + src/owner-channel/voice: the 13:30 browser proof passed (yes, no, "11 instead" read by Claude, booking moved to in_window / declined / counter_offer with transcript in the shared store; replies typed into the call page, since a headless browser has no mic). Twilio call code is built but no real call was made: blocked on TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, OWNER_TEST_PHONE, plus a long-running tunnel and VOICE_AGENT_URL + USE_REAL_VOICE=1 on Vercel.
