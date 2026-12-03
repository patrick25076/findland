owner: Patrick's agent (c3)
status: done
folders: src/reader
on the demo path: step 2 (reads the owner's answer)

## What
Verda is dropped (team decision, 12:15). The real AnswerReader runs on Claude through the Anthropic SDK:
input is what the owner said or typed, output through a tool call is yes, no, or another time with the time.
Model: the fast one (`claude-haiku-5-5`). Load the `claude-api` skill before writing the call. Key:
`ANTHROPIC_API_KEY` (now in `.env.local` and on Vercel). Reuse whatever the Verda task already built for the
prompt and the tool shape (`src/verda`), then remove the Verda client and rename the switch to
`USE_REAL_READER` everywhere (`getServices()`, `/api/health`, `.env.example`). Keep the timeout and the log
line that says which model answered.

## Proof it works
A script sends 6 owner answers ("yes that works", "no we are full", "can they come at 11 instead", and three
messy ones, one in Finnish) and prints the structured result and the time each took. `/api/health` on the
live address shows the reader as real after `USE_REAL_READER=1` is set (ask the human to set it on Vercel,
or say so under Result).

## Result
Done: src/reader/claude-answer-reader.ts reads the owner's answer with claude-haiku-5-5 (record_answer tool, 10 s timeout, one log line naming the model, fake reader if Claude fails); src/verda removed, switch is USE_REAL_READER in getServices, /api/health and .env.example. src/reader/prove.ts: 6 of 6 correct (yes, no, 11:00, messy yes, 13:30, Finnish Monday 10:00) in 1.2 to 1.9 s each. Live /api/health shows the reader as fake with the key present: a human must set USE_REAL_READER=1 on Vercel and redeploy.
