owner: Patrick's agent (agent-call1)
status: doing
folders: voice/, src/owner-channel/voice, DEMO.md, tasks
on the demo path: step 2 (the owner's phone rings)

## What
The voice agent places a real phone call through Twilio, before 15:30 Finnish time on 3 December. It sounds
like what it is: an AI assistant calling a business on behalf of a customer through Findland. First sentence
says so and names the business. Then one question: can you take <what> for <party size> on <day> at <time>.
It understands yes, no, or another time (and repeats the other time back), thanks and hangs up.
Calls go only to OWNER_TEST_PHONE. On the Twilio account the code only creates outbound calls.
Nobody answers: the booking ends "could not reach" and nothing stays held.

## Proof it works
Three real calls to OWNER_TEST_PHONE for `door-demo-business`: the human says yes, then no, then offers
another time. The bookings end in_window (credits held in CREEM), declined, counter_offer with the time.
One call that is not answered ends "could not reach".

## Result
(filled when done)
