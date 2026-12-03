# AGENTS.md

## Assistants that book through FindLand

- Connect over MCP (streamable HTTP, no sign-in): `https://mcp.findland.app/mcp`. The same in short for the web:
  https://findland.app/agents.md
- Tools: `find_businesses` (ranked, every fact with its source), `get_business`, `request_booking`, `get_booking`
  (pass `wait: true` and `seen`: it answers when the status changes), `answer_offer`, `cancel_booking`.
- Confirm the service, time, party size and guest name with the person before `request_booking`. Never book
  without their yes. The guest pays the business directly; FindLand only charges the business.
- Follow `next_step` in every answer. A refusal says why and what to do instead.

## Coding agents in this repo (Codex, Cursor, Kiro and others)

Read `CLAUDE.md` in this folder and follow it exactly. It is the single source of rules for this repo.

The three that matter most:
1. Work on your own branch (in your own worktree if your tool has them). Never work on `main` directly.
2. Ship with one command: `pnpm ship "area: what changed"`. It commits, rebases on `origin/main`, runs the
   check and pushes fast-forward. Never push by hand, never force, never `--no-verify`.
3. Stay inside the folders your task file in `tasks/` names. Never add dependencies, never edit shared
   config or `src/contracts` shapes that already exist.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
