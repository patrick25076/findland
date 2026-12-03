# Rules for every coding agent (Codex, Cursor, Kiro and others)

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
