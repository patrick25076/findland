owner: Patrick's agent (c3)
status: doing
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
