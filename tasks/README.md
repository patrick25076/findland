# Tasks: one file per task

One file per task means two agents can never collide on a shared board.

- File name: `<area>-<short-name>.md`, for example `keenable-evidence-table.md`.
- To take a task: set `owner` and `status: doing`, then ship that one change straight away
  (`pnpm ship "tasks: take keenable-evidence-table"`). If the ship hits a conflict on that file, someone took it
  first: drop it and pick another.
- A task fits in 30 to 45 minutes, names the folders it may touch, and says how to prove it works.
- When done: `status: done`, one line under "Result", ship.

Template:

```
owner: (name, or name's agent)
status: todo | doing | done
folders: src/keenable
on the demo path: step 2

## What
One or two sentences.

## Proof it works
The exact thing to run or open, and what you should see.

## Result
(filled when done: what shipped, what is still faked)
```
