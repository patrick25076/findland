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

Background service (3 Dec, 11:10 UTC): the voice service now runs on the cloud machine without a terminal, in
the tmux window `voice` (session `hack`), started by `voice/run.sh` from the `agent-v1` work folder. It uses
plain node with tsx as a dev dependency, restarts itself after an exit (tested with a kill), and logs to
`/tmp/voice.log`. Checked: `localhost:8787/health` answers 200 with store=redis, and the browser call page
passed `voice/prove.ts` again in a real browser (yes -> in_window, no -> declined, "11 instead" ->
counter_offer at 11:00, transcripts saved, read by Claude). The old start failed because `pnpm dlx` asks a
question about build scripts and has no terminal to ask in.

Still for a human to decide:
1. The public address. The firewall allows SSH only and temporary cloudflared tunnels answer 429 today.
   Either deploy `voice/` to Railway, or open ports 80 and 443 and point voice.findland.app at this machine
   with Caddy in front of port 8787. Until then only this machine can reach the service, so Vercel cannot.
2. After that: set `VOICE_AGENT_URL` and `USE_REAL_VOICE=1` on Vercel.
3. A real phone call still needs the four Twilio values and `VOICE_PUBLIC_URL` (health says phone=false).
4. The window does not come back after a reboot. Run the start command in `voice/README.md` again.
