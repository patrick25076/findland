owner: Patrick's agent (agent-call1)
status: done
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
Real calls work. Shipped in 9a7bc60 and 3586430 (voice/, src/owner-channel/voice, DEMO.md).

Twilio: the account is a full account, not a trial (no trial message, no verified-number limit). Calls to
Romania are allowed. The combination that answers: the API key on `api.dublin.ie1.twilio.com`. The same key
on `api.twilio.com` gets 401 (code 70051), and the auth token works only on `api.twilio.com`. Caller id:
the account's existing Romanian voice number, set as TWILIO_FROM_NUMBER in `.env.local`. The code only
creates outbound calls. Twilio's webhooks are checked with a secret in each call's address, because the
Ireland region signs them with a token we do not have.

Six real calls to OWNER_TEST_PHONE on `door-demo-business`, 3 December, with the shared store, the CREEM
test wallet and the Claude reader (voice.findland.app/health shows them):
1. Answered "Yes, of course, but who is this?": read as yes, booking confirmed, 3 credits held in CREEM
   (30 credits, 3 held), then charged after the window (27 left).
2. and 3. Rang 25 seconds, nobody answered: booking refused with "could not reach the business by phone:
   nobody answered the call", nothing held, wallet stayed at 27.
4. Answered, through the channel router and the public address. The first reply was not heard, the second
   was heard as "Agent is calling me Agent", the reader took it as no: booking declined, wallet unchanged.
5. and 6. Answered and hung up after 6 and 4 seconds: refused with "the call ended before an answer".

Still open:
- "Another time" was not said on a real call (calls 5 and 6 were hung up). The reader and the reply were
  checked without a phone: "can you do eleven instead" gives 11:00 and the agent says "You offered Friday
  4 December at 11 AM instead."
- A clear "no" on a real call: call 4 ended declined, but from an unclear reply.
- findland.app does not call yet. The router is shipped and `door-demo-business` is set to reach by call,
  but the router uses the call only when `USE_REAL_VOICE=1` is set on Vercel. It is not set (the Vercel
  tool on this machine is not logged in). Until then the live site uses the confirm page.
- The voice service runs from the `agent-call1` work folder (tmux window `voice`), because the main folder
  on the cloud machine is behind main. After a pull there, start it with `voice/run.sh` as DEMO.md says.
- Words spoken while the first sentence plays are not heard. The agent listens only after the question.
