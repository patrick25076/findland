# DEMO: the only path that matters

Work that is not on this path does not get built today. Full plan: `PLAN.md`.

## The 90 seconds (one plumber, end to end)

1. A plumbing business that takes jobs by phone. Name it: its card appears with its own logo, services, area
   and hours, every fact with its source. (Keenable)
2. In Claude: "I have a leaking pipe, can someone come tomorrow at 9:00?" The owner's phone gets the request,
   the owner confirms, Claude shows the appointment. (MCP tools, owner channel)
3. The cancel window ends on screen. One credit leaves the wallet, and the owner's screen shows the job, the
   fee and the receipt. (CREEM)
4. The wallet is empty. The next request is refused.

Only if task e1 passed its proof three times: between 3 and 4, change a price on a page we control, the
profile updates on screen. (Keenable Monitor)

## Live address

- Main address: https://findland.app (same app also on https://findland-app.vercel.app)
- Last good version: (D fills this in after each checkpoint, and pins the main address to it at 15:30)

## Prepared businesses (tested, with consent or played by a teammate)

1. (fill in)
2. (fill in)
3. (fill in)

## Mocked right now

(Every step that is faked is listed here. Remove the line when it becomes real.)
- Door builder: fake
- Real or fake per service is set by USE_REAL_* env values and shown at /api/health. The MCP tools and owner pages still import the fakes directly until their owners switch to getServices() from src/services
- Wallet: real CREEM test-mode code in src/creem, used when USE_REAL_CREEM=1; webhook secret not yet on Vercel
- Real voice, Verda reader and store are slots in src/services (real-voice.ts, real-verda.ts, real-store.ts) that tasks a4, c2 and s1 fill in
- Voice call: built (voice/, task a4) and proven in a browser with typed replies. Off on Vercel until VOICE_AGENT_URL and USE_REAL_VOICE=1 are set; no Twilio keys yet, so no real phone call has been made
- Owner channel: fake
- Answer reader: fake
- Store: in memory
- Earnings receipt: "page version" is the time the fact was read, until t1 stores the Time Machine copy
- Owner pages: claiming a door has no code check yet; while the wallet is fake, a pack button adds its credits without a payment and the fake wallet takes 1 credit per booking whatever the door's fee

## Backups

- Call does not connect: the confirm page on the owner's phone.
- Claude connector fails: our own chat page, same tools.
- Network fails: the 2-minute video.
