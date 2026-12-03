# How we built it

Four people and many coding agents built Findland in one day, all pushing to one `main` branch.
This page says how that worked, where it failed, and what we changed when it did.
Every number below was counted with the command next to it on 3 December 2026. Commits and tasks were
recounted at 16:02 Finnish time. The GitHub check counts, the work folders and the account split are from 15:20.

## The numbers

| What | Count | How it was counted |
|---|---|---|
| Commits on `main` | 296 | `git rev-list --count origin/main` |
| First commit | 3 Dec 2026, 10:31 Finnish time | `TZ=Europe/Helsinki git log origin/main --reverse --date=format-local:'%H:%M' --format='%ad %s'`, first line |
| Merge commits | 0 | `git rev-list --count --merges origin/main` |
| Revert commits | 0 | `git log origin/main --format=%s`, subjects that start with "revert" |
| Task files | 53 | files in [`tasks/`](../tasks) without `README.md` and the one `NOTE-` file |
| Tasks by status | 46 done, 6 doing, 1 cut | `grep -h '^status:' tasks/*.md`, minus the template line in the README |
| Commits that only take a task | 45 | subjects that start with `tasks: take` |
| Commits that only add a dependency | 5 | subjects that start with `deps` |
| GitHub accounts that pushed | 2 | `git log origin/main --format=%an` (227 and 30 commits at 15:20) |
| Agent work folders on the build machine | 54 | `git worktree list`, minus the main checkout |
| Checks run on `main` by GitHub | 238 for the app, 12 for the connector | `gh run list --branch main --limit 300` |
| App checks: passed, failed, cancelled | 71, 4, 163 | same command, by result |
| Connector checks: passed, failed | 12, 0 | same command |

A cancelled check is not a failure. The workflow cancels a run when a newer commit lands, so only the
newest state of `main` is checked. With a commit about every 67 seconds on average, most runs are overtaken.

### Commits per hour (Finnish time)

| Hour | Commits | Tasks first marked done |
|---|---|---|
| 10:31 to 10:59 | 10 | 2 |
| 11:00 to 11:59 | 58 | 10 |
| 12:00 to 12:59 | 27 | 5 |
| 13:00 to 13:59 | 55 | 7 |
| 14:00 to 14:59 | 74 | 13 |
| 15:00 to 15:59 | 72 | not recounted |

Commits: `TZ=Europe/Helsinki git log origin/main --date=format-local:'%H' --format='%ad' | sort | uniq -c`.
Tasks: commits under `tasks/` that add or remove the text `status: done`
(`git log origin/main -S'status: done' -- tasks`), 41 in total. It is a close count, not an exact one:
a task that was reopened and closed again is counted twice.

The dip at 12:00 is real. Three checks in a row failed between 12:13 and 12:20, and shipping slowed
until the fix landed at 12:21. See "What went wrong".

## Who did what

Two GitHub accounts pushed. At 15:20: Patrick's (227 commits) and Ioan's (30 commits, all in
[`mcp-server/`](../mcp-server), the README and the brand files). Almost every commit was written by a
coding agent that one of them started and gave a task. Travis and Daniel did not push code. Their work
was the sponsor workshops, the demo businesses, breaking the live site after each checkpoint, the
script and the video ([`TEAM-PLAYBOOK.md`](../TEAM-PLAYBOOK.md)).

Owners named in the task files at 15:20 (`grep -h "^owner:" tasks/*.md`): 43 tasks by Patrick's agents, 4 by Ioan's agent,
2 by Patrick himself.

## One task file per piece of work

Rules: [`tasks/README.md`](../tasks/README.md).

- One file per task. There is no shared board, so two agents never edit the same list.
- A task names the folders it may touch, the step of the demo it serves, and the exact proof that it works.
- To take a task an agent sets `owner` and `status: doing` and ships that one change first. If that ship
  hits a conflict on the file, someone else took it first.
- When done, the agent writes one "Result" section: what shipped, what it ran, what is still faked.

The Result sections are the honest record of the day. Several say "blocked", "not proven" or "bar not
met" in plain words. One example: [`tasks/vl1-natural-voice-call.md`](../tasks/vl1-natural-voice-call.md)
stays `doing` because no real call had ended with a recorded answer.

## Each agent in its own work folder

Rules: [`CLAUDE.md`](../CLAUDE.md).

- Each agent starts in its own git worktree and branch. It never works on `main` and never switches to it.
- [`.claude/settings.json`](../.claude/settings.json) lets an agent run only a short list of commands
  without asking. It refuses force pushes, `--no-verify`, `git reset --hard`, `git stash`, `git clean`,
  switching to `main`, and reading `.env.local`.
- When a session starts, [`scripts/session-start.mjs`](../scripts/session-start.mjs) installs
  dependencies if they are missing, turns the push guard on, fetches `main`, and prints how far behind the
  branch is and the last 8 commits.
- Shared shapes live in one folder, [`src/contracts/`](../src/contracts), one file per shape and no index
  file. Changes there are additive only. Four commits touched it under the `contracts` name all day.
- One feature is one folder. Agents add a new file in their own folder before they add a line to a shared file.
- A new dependency ships alone, at once, before any other work. That happened 5 times.

## One command to ship

Code: [`scripts/ship.mjs`](../scripts/ship.mjs). Used as `pnpm ship "area: what changed"`. In order:

1. If an earlier ship left a rebase open, it finishes it. It stops if a file still has conflict markers.
2. It commits everything in the work folder. It refuses to commit a `.env` file other than `.env.example`.
3. It fetches `origin/main` and rebases the branch on it.
4. It prints "Landed on main while you worked" with the new commits. If `src/contracts` changed it says
   so. If `package.json` or the lockfile changed it installs.
5. It runs `pnpm check`: typecheck, then the production build.
6. It pushes with a plain `git push origin HEAD:main`. No force, ever.
7. If the push is refused because someone shipped first, it waits 0.3 to 1.8 seconds and goes back to
   step 3, up to 8 times. It runs the check again only when the new commits could break this work: they
   touched `src/contracts`, the dependencies, or a file this branch also changed.
8. It stops with a clear message on a conflict or a failed check. Nothing is pushed in either case.

Result: 296 commits, no merge commit, a straight history. The "Landed on main" list replaced a shared
changelog. Each agent read what changed at the moment it mattered, right after its own ship.

## The push guard

- [`.githooks/pre-push`](../.githooks/pre-push) blocks any push to `main` that is not a fast-forward, and
  any deletion of `main`. It applies to people and tools alike.
- [`scripts/setup-git.mjs`](../scripts/setup-git.mjs) turns that hook on. It runs on `pnpm install` and
  at the start of every agent session, so no clone is without it.
- [`scripts/protect-main.mjs`](../scripts/protect-main.mjs) asks GitHub for the same rule on the server.
  It was run at 10:32. The rule "main only moves forward" is active on the repository
  (`gh api repos/{owner}/{repo}/rulesets`).

## The check on every push

- [`.github/workflows/main.yml`](../.github/workflows/main.yml): on every push to `main` it installs with
  the frozen lockfile, runs `pnpm check` (typecheck and build), then builds once more. Time limit 8 minutes.
- [`.github/workflows/mcp-server.yml`](../.github/workflows/mcp-server.yml): on pushes that touch
  `mcp-server/` it runs `make check` (lint, types, tests) and `make evals` (ranking cases).

A limit to state plainly: the app's unit tests (10 `*.test.ts` files under [`src/`](../src), run with
`pnpm dlx tsx --test <file>`) are not part of `pnpm check`. Agents ran them by hand and wrote the count
in the task's Result. Only the connector's tests run on every push.

## Two helper agents

- [`.claude/agents/reviewer.md`](../.claude/agents/reviewer.md): reads a diff it did not write, before it
  ships. Used for changes to payments, credits, outside actions and `src/contracts`. It looks for a retry
  that could charge twice, a webhook accepted without its signature, a key in a log. It cannot edit files.
- [`.claude/agents/demo-tester.md`](../.claude/agents/demo-tester.md): walks the demo on the live address
  like a judge, with screenshots and times, and answers GO or NO-GO. It never changes code.

## The end-to-end check, by an agent acting as a judge

Task: [`tasks/h1-end-to-end-check.md`](../tasks/h1-end-to-end-check.md). Table:
[`DEMO.md`](../DEMO.md), "Checked end to end at 13:40". Screenshots: [`docs/e2e/`](e2e).

One agent was told to act as a judge who had never seen the product. It ran 12 steps on the live site
with real Keenable, the CREEM test wallet, the shared store and the Claude answer reader: health, map,
build a profile, claim and top up, the four tool calls, the owner's three answers, the charge, a second
charge attempt, a cancel, a refusal, the chat page, the receipt, and the connector's own checks.

- 3 runs. Run 3 passed all 12 steps.
- 6 breaks found and fixed on the way, each shipped alone.
- The task asked for two runs in a row with nothing to fix. That did not happen. Run 2 had an unclear
  refusal reason, and one more break was fixed after run 3. The task file says so.

The biggest find: the tools and the owner pages on the live site were still using the fake wallet and
the fake profile builder. Every unit test passed, because they test against fakes by design. Only a
run on the live address showed it.

## What went wrong

| When | What happened | What caught it | What we changed |
|---|---|---|---|
| 11:33, then 12:13 to 12:20 | 4 checks on `main` failed. The ship check ran the typecheck only, and pages that typecheck can still fail the production build | The GitHub check and the Vercel build | Fixed at 12:21. At 12:22 `pnpm check` became typecheck plus build, so a broken build can no longer be shipped |
| 14:03 | One more build break: a page had to be prerendered | The build | Fixed forward in one commit |
| 12:16 to 13:07 | The live site ran on fakes for the wallet and the profile builder while tests were green. Two task files were marked "live proof blocked" | Agents that refused to call a task done without a live proof, then the end-to-end check | The tools and owner pages read their services from one place, [`src/services/index.ts`](../src/services/index.ts). [`/api/health`](https://findland.app/api/health) says real or fake per service |
| Before 13:40 | One test booking was marked charged with a fake charge id, and CREEM was not debited. A local server shared the live store but ran the fake wallet | The end-to-end check compared the app's wallet with CREEM | Not fully closed. The rule now is: a local server pointed at the live store must run the real wallet. It did not happen again in runs 2 and 3 |
| 13:40 | The end-to-end check claimed a real plumber's profile to test with, and could not delete its own test data | The check's own Result section | Task [`clean1`](../tasks/clean1-store-clean-and-claim-guard.md) removed the data at 14:05 and added a claim guard ([`src/claim/guard.ts`](../src/claim/guard.ts)). Checks now claim and book only our own demo businesses |
| 15:00 | Every reachable business became bookable. A real one could have been phoned by a test | Seen while planning the change | The demo-mode switch ([`src/outreach/`](../src/outreach)) shipped in the same commit. It is the default, and it sends every contact to the team |
| Afternoon | The natural voice call interrupted the owner on real calls | A person on the phone, then a self-test of 24 simulated calls | A second engine, the voice bridge ([`voice-bridge/`](../voice-bridge)), was measured with simulated owners and one real call, then set on the server. Its task file says what is still not good: no real call on it has ended with a recorded yes |

No commit was reverted. Every break was fixed forward within minutes, which the 5-minute rule in
[`CLAUDE.md`](../CLAUDE.md) allows. Had a fix taken longer, the rule was to revert.

## What we would keep

- The task file as the unit of work. It gave each agent a small scope and a proof to run.
- The ship command. 296 commits from more than 54 work folders reached `main` with no merge commit and no force push.
- "Reading the code does not count." A task is done when someone ran it for real. That rule found the
  fake wallet on the live site.

## What we would change

- Run the app's unit tests inside `pnpm check`. Today they run by hand.
- Run the build in the ship check from the first minute. We added it after four red checks.
- Give every test its own store from the start. Sharing the live store with local servers caused the one
  billing error of the day.
