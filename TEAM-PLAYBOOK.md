# Team playbook: 4 people, one day, one working demo

For the four humans. The agents read `CLAUDE.md`; this page is how we work together.

## The score we are playing for (main track, 100 points)

Works (20) + CREEM and Keenable both central (20) + someone would pay and the pricing makes sense (20) +
original (20) + demo runs (20). Sales and traction score nothing on day 1. Only the main track decides the top 40.
So: both sponsor tools visible in the demo, a price a judge believes, and a demo that cannot fail.

## Roles (one owner per area, decided before 09:30)

| Who | Owns | Folder |
|---|---|---|
| A (Patrick) | Gateway and agent logic, integration, final say on scope | `src/gateway`, `src/contracts` |
| B | Keenable: find businesses, extract facts, keep them fresh | `src/keenable` |
| C | CREEM: pricing, checkout, credits, webhooks | `src/creem` |
| D | What the judge sees: UI, demo script, video, pitch | `src/app`, `DEMO.md` |

One person (D) stops building at 15:30 and owns video + pitch. The 2-minute YouTube video is mandatory.

## The day (Thursday, dev 09:30 to 18:00)

| Time | What |
|---|---|
| 09:00 | Brief. Everyone listens for: what CREEM and Keenable people say they want to see |
| 09:30 | 20 minutes, all four: pick the idea, write `DEMO.md` (5 to 7 steps), split into task files in `tasks/` |
| 09:50 | A creates the repo (first commit happens now, never before) and runs the 8 setup steps below |
| 10:00 | A + one agent write `src/contracts` (the shared shapes) and fake versions of every service. 30 minutes |
| 10:30 | Everyone builds their area against the fakes. One person per workshop at most (CREEM 10:30, Keenable 11:30) |
| 11:30 | CHECKPOINT 1: the whole demo path runs end to end with fakes on the live URL |
| 13:30 | CHECKPOINT 2: real Keenable and real CREEM (test mode) on the demo path |
| 15:30 | FEATURE FREEZE. Only fixes. D records the backup video. Run the demo 3 times in a row |
| 16:30 | Dinner in shifts. Video uploaded to YouTube. README with credits for open-source used |
| 17:30 | Submit (deadline 18:00). Do not wait for 17:55 |
| 18:15 | Round 1: 1:30 pitch + demo, 1:30 questions |

Lunch 11:00 to 13:00 and the sauna are optional. Eat in shifts.

## Setup at 09:50 (person A, about 15 minutes, on the cloud machine)

1. Create the project (`pnpm create next-app`), then copy the kit in: everything from `~/hack-kit/team/`.
2. `node scripts/kit-install.mjs` (adds `pnpm ship`, the push guard, the ignore lines).
3. First commit, create the PUBLIC GitHub repo, push. Add the three teammates as collaborators.
4. `node scripts/protect-main.mjs` (GitHub itself refuses force pushes and deletion of main; tested).
5. Connect the repo to Vercel in the browser (Add New, Project, pick the repo). Put the keys into Vercel's
   Environment Variables and into `.env.local`.
6. Everyone: clone, `pnpm install`, copy `.env.local` from A (private message, never the team channel).
7. Everyone: open Claude once in the repo folder, accept the trust question and the tool servers question.
8. A writes `src/contracts` and the fakes with one agent. Nobody else builds before that is shipped (30 minutes).

## How each person runs agents

- One terminal tab per agent, in the repo folder: `claude -w <yourname>-<task> --permission-mode auto`. That gives the agent its own
  copy of the code and its own branch. Give it one task file.
- When the agent says it is done, it has already shipped with `pnpm ship`. Close the tab, start the next.
- Other tools (Cursor, Codex) follow the same rules through `AGENTS.md` and ship with `pnpm ship` too.
- Do not use Claude's background mode (`--bg`) for building: it opens pull requests on its own branch and
  never pushes to main, which is not how we work today.
- You, the human, also ship with `pnpm ship "area: what changed"`. Nobody pushes by hand.

## How we stay in sync (fast, no meetings)

- One Discord channel for the team. Three kinds of message only: "taking X", "shipped X", "changing contract Y".
- `main` always works and auto-deploys. Everyone ships small pieces straight to `main` with `pnpm ship`.
  No pull requests, no long branches.
- Humans plan, agents build. `tasks/` holds one file per task. A human writes the task and hands it to their
  own agent. Agents never pick tasks from other people's areas.
- One owner per folder (table above). Broken thing in someone else's folder: tell them, do not fix it.
- Person A owns everything shared: dependencies, config, the root layout, global CSS, `src/contracts`.
  Adding a field to a contract: just do it and say so. Changing or removing one: ask A first.
- Every `pnpm ship` prints what landed on main meanwhile. That is the news feed. No shared notes file.
- Stand-up at each checkpoint, 5 minutes, standing: what works on the demo address, what is blocking.

## The demo never runs on "whatever main is right now" (all of this was tested on 3 Dec)

- Every push to main goes live on the main address by itself, about 20 seconds after the push. Each version
  also keeps its own fixed address, open to anyone, and that address never changes.
- To PIN the main address to a version that passed: in Vercel open Deployments, pick the good version, menu,
  "Instant Rollback" (or `vercel rollback <its address>`). It takes 2 seconds. From then on new pushes still
  build but do NOT replace what the judges see.
- To UN-PIN: pick the newest version, "Promote" (or `vercel promote <its address>`). After that, pushes go
  live by themselves again.
- Rule: after each checkpoint D runs the demo on the newest version. If it passes, D writes its fixed address
  into `DEMO.md` as "last good". At 15:30 D pins the main address to "last good" and it stays pinned for the
  video and the pitch. Un-pin only for a fix that D has re-run.
- Webhooks (Creem, voice) point at the main address, and all versions share one database, so a pinned
  version still sees live data. Check this once at checkpoint 2.
- GitHub runs the full check and build on every push to main (about 50 seconds). A red cross there means the
  newest version is broken: its author fixes or reverts within 5 minutes.

## If something breaks

- `main` red (the GitHub check failed): the author fixes within 5 minutes or reverts. Anyone may revert after that.
- An agent is stuck in a conflict: let it run `pnpm ship` again after fixing the files. Still stuck: close it,
  start a fresh one on the same task. Its work so far is in its branch, nothing is lost.
- A sponsor API is down or slow: switch that service to its fake and keep building. Tell the team.
- Internet down (train): everything runs locally with fakes. Commit locally, ship when back online.
- Demo risk at 15:30: cut the step. A smaller demo that works beats a bigger one that might.

## Rules of the event we must not break

- The repo has zero commits before the event starts. Nothing copied from older projects.
- Open-source libraries, APIs and models are fine if credited in the README.
- Submit: 2-minute YouTube video, short description, public GitHub repo, tick the challenges.
- Sponsor APIs within their terms. No data used without consent.
