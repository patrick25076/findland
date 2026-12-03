owner: Patrick's agent (c2)
status: cut
folders: src/verda
on the demo path: step 2 (reads the owner's answer). Also our entry for the Verda bounty.

## What
The real AnswerReader on Verda Inference (works like the OpenAI API, base address
`https://inference.verda.com/v1`, key `VERDA_API_KEY`). Input: what the owner said or typed. Output through
a tool call: yes, no, or another time with the time. If Verda is slow or down, fall back to Claude and log
which one answered. Not tested by us before today: check the model list first.

## Proof it works
A script sends 6 owner answers ("yes that works", "no we are full", "can they come at 11 instead", and three
messy ones) and prints the structured result and the time each took. The log shows the call went to Verda.

## Result
CUT 12:15: the team dropped Verda. The reader moves to Claude, see tasks/c3-answer-reader-claude.md.
BLOCKED on keys, status stays doing. Shipped src/verda/verda-answer-reader.ts (Verda chat completions with a record_answer tool call, model picked from /v1/models preferring Flash, VERDA_MODEL overrides; falls back to Claude Haiku 5.5, then the fake; one log line per call naming who answered), plugged into src/services/real-verda.ts behind USE_REAL_VERDA. Proof script src/verda/prove.ts runs the 6 answers, but this worktree has no VERDA_API_KEY and no ANTHROPIC_API_KEY, so every answer was read by the fake. Needed: VERDA_API_KEY (and ANTHROPIC_API_KEY for the fallback, missing from .env.example) in .env.local and on Vercel, then rerun `pnpm dlx tsx --env-file=.env.local src/verda/prove.ts` and check that the lines say verda.
