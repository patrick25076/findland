# Voice agent (task a4)

Calls the owner of a claimed door, says first that it is an AI assistant, asks one question, and writes the
answer (yes, no, or another time) and the call transcript onto the booking. Claude reads what the owner said
(`src/reader/claude-answer-reader.ts`). Written fresh during the event. Nothing was copied from older code.

## Run it on the cloud machine

```
pnpm dlx tsx --env-file-if-exists=.env.local voice/server.ts      # port 8787, needs the KV_* store env
cloudflared tunnel --url http://localhost:8787                    # gives a public https address
```

Then on Vercel: `VOICE_AGENT_URL=<that address>` and `USE_REAL_VOICE=1`. `/health` shows the store and
whether the phone is set up.

## Two ways the owner hears it

- Browser (works now): the owner's phone opens `<address>/`. A request rings there. "Answer call" speaks the
  questions (browser speech) and listens through the mic (Chrome). A text box is there if the mic fails.
- Phone call (Twilio): set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `OWNER_TEST_PHONE`
  and `VOICE_PUBLIC_URL` (the tunnel address). Each request then calls `OWNER_TEST_PHONE` only, a teammate's
  phone, never the number on the door, never a +358 number. Twilio speaks and hears; Claude reads the answer.
  Twilio's webhooks are checked with their signature.

## Proof

`pnpm dlx tsx --env-file-if-exists=.env.local voice/prove.ts start` makes a test door and three requests and
prints the call pages. Answer them, then `voice/prove.ts check <booking ids>` prints status, answer, transcript.
