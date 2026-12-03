# Voice agent (task a4)

Calls the owner of a claimed door, says first that it is an AI assistant, asks one question, and writes the
answer (yes, no, or another time) and the call transcript onto the booking. Claude reads what the owner said
(`src/reader/claude-answer-reader.ts`). Written fresh during the event. Nothing was copied from older code.

## Run it on the cloud machine

Start it (from the repo folder, needs no terminal, survives a disconnect):

```
tmux new-window -d -t hack -n voice -c "$PWD" "$PWD/voice/run.sh"
```

`voice/run.sh` starts the service with plain node (`node --env-file-if-exists=.env.local --import tsx
voice/server.ts`, the same as `pnpm voice`), restarts it 2 seconds after any exit, and writes everything to
`/tmp/voice.log`. Port 8787, needs the `KV_*` store env in `.env.local`.

- Check: `curl localhost:8787/health` answers 200 with the store and whether the phone is set up.
- Restart after a code change: `pkill -f "tsx voice/server.ts"` (the loop starts the new code).
- Stop: `tmux kill-window -t hack:voice`.
- After a reboot the tmux window is gone: run the start command again.

Do not start it with `pnpm dlx tsx`: outside a terminal pnpm stops with "IO error: not a terminal".

The service listens on localhost only as far as the outside world goes: the firewall allows SSH only. To use
it from Vercel it needs a public https address (Railway, or ports 80 and 443 opened for a domain with Caddy
in front of port 8787). Then on Vercel: `VOICE_AGENT_URL=<that address>` and `USE_REAL_VOICE=1`.

## Two ways the owner hears it

- Browser (works now): the owner's phone opens `<address>/`. A request rings there. "Answer call" speaks the
  questions (browser speech) and listens through the mic (Chrome). A text box is there if the mic fails.
- Phone call (Twilio): set `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_REGION`,
  `TWILIO_EDGE` (the key's own region, today ie1 and dublin), `TWILIO_FROM_NUMBER`, `OWNER_TEST_PHONE` and
  `VOICE_PUBLIC_URL`. Each request for a demo business then calls `OWNER_TEST_PHONE` only, never the number on
  the door, never a +358 number. One call at a time. Twilio speaks and hears, Claude reads the answer. Nobody
  answers within 25 seconds: the booking ends refused with "could not reach".
  Real call proof: `USE_REAL_VOICE=1 node --env-file-if-exists=.env.local --import tsx voice/call-proof.ts yes`.

## Proof

`node --env-file-if-exists=.env.local --import tsx voice/prove.ts start` makes a test door and three requests and
prints the call pages. Answer them, then `voice/prove.ts check <booking ids>` prints status, answer, transcript.
