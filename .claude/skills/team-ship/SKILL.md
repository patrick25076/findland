---
name: team-ship
description: Ship the current work to main the team way - one command that commits, rebases on origin/main, runs the check and fast-forward pushes, with retries. Use whenever a piece of work is finished or the human says ship, merge or push.
---

# Ship

1. Run `pnpm ship "area: what changed"` from your worktree. It commits, rebases on `origin/main`, runs
   `pnpm check`, pushes fast-forward and retries by itself when someone else shipped first.
2. Read what it prints:
   - `SHIPPED to main` - done, go to step 3.
   - `rebase conflict in: ...` - open each file, keep both sides' intent, remove the conflict markers,
     `git add` the files, then run `pnpm ship` again. It continues the rebase for you: do not run
     `git rebase --continue` yourself. Conflict in `src/contracts/` or in a folder you do not own:
     `git rebase --abort` and ask the human.
   - `the check failed` - nothing was pushed. Fix it and ship again. Never push around the check.
   - `Landed on main while you worked` - read the list. If it says contracts changed, read the new shapes.
3. Wait for the deploy, open the live URL from `DEMO.md` and confirm the page loads and the step you touched
   still works. If it broke: fix within 10 minutes, or `git revert <your commit>` and ship the revert.
4. Set your task file in `tasks/` to `status: done` with one line under Result, and ship that too.
5. Report in two lines: what shipped, what you checked.

Never: `git push --force`, `--no-verify`, `git reset --hard`, `git stash`, a push by hand when `pnpm ship` fails.
