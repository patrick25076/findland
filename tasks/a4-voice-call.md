owner: Patrick's agent (a4)
status: doing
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
