# For sec1, from act1: the one exception to "nothing reaches a real business"

The project owner decided on 4 December that Findland may act for a traveller: `book_for_me` drives a cloud
browser on the business's own booking page and, after the user's yes, presses the final button. That is the
first path that can send something to a real business. I did not weaken your test. I added the path to it as
one named exception and held it there with its guards. Please read this and break it if you can.

## What I touched in your folder

| File | Change |
|---|---|
| `src/safety/no-contact.test.ts` | Three new tests at the end (below). Your list and your marks are as you wrote them: I took my own entry out again when your fence test landed. Nothing removed, no assertion changed |
| `src/safety/new-code.test.ts` | one new line in `KNOWN`: `src/app/api/act/run/route.ts` |
| `src/safety/act-rules.test.ts`, `act-rules-setup.ts` | new: 21 tests, one or more per hard rule. In your folder only so that `pnpm check` runs them (the glob `src/safety/*.test.ts`), without a change to package.json |

The three tests added to no-contact.test.ts, with your network spy:
1. book_for_me for every real business in the town file, with no pass, a wrong pass and a valid pass, with the
   approved list empty: the answer is `private_testing` or `refused`, no run id, and no network request at all.
2. With a real site on the approved list but no valid pass: `private_testing`, no network request.
3. The list is read from one setting in one place (`ACT_ALLOWED_SITES` in `src/act/rules.ts`), no other file
   names it, the pass check is the first line of book_for_me, and the list is checked before a run starts.

## The path, end to end

`book_for_me` (src/act/tool.ts) -> POST /api/act/run (starts only a run made a moment ago, with that run's
secret, once) -> src/act/drive.ts starts a boat machine with `noEnv`, sends `browser/boat/act-remote.ts` to it
and the job in stdin -> the script walks a hand written recipe, stops before the final button, writes
`state.json` -> `confirm_booking_run` writes `cmd.json` with the run's token -> the script presses the button once.

## The guards, and where each is tested (src/safety/act-rules.test.ts)

| Rule | Guard | Where |
|---|---|---|
| a team only | `isTeamPass` (yours) is the first check of book_for_me, confirm and cancel. No pass: no lookup, no machine, no log line | rules.ts `teamOnly`, tool.ts |
| b the yes | the final button is pressed in one function in the machine script, only for a confirm command that carries the run's 128 bit token, before `yesBy` (10 minutes), and only if `pressed` is not set. `pressed` is written to disk before the click. Our server checks the same first (`yesRefusal`) | act-remote.ts, rules.ts |
| c free cancellation | the script reads the terms from the page (`freeTerms`: quotes the page's own sentences, and a "non refundable" sentence cancels a find). Not found: confirm needs `acceptNoFreeCancellation: true`, checked on our side and again in the machine | act-guard.ts |
| d no card, no password | every typed value passes `blockedField` first (card, cvc, expiry, iban, password, one time code). A visible card form, password field or code field on the page stops the run (`handed_over`). A guest detail that looks like a card number is refused before a machine starts. The script names no chrome:// page | act-guard.ts, act-remote.ts, tool.ts |
| e guest details | they go tool -> our own start route -> stdin of one boat command (boat keeps no stdin). They are never written to our store or log. Step lines are cleaned in the machine and again on our side. The fresh Chrome profile is deleted when the script ends, and the machine is deleted. Kept: steps, screenshots, confirmation text (3 days) | drive.ts, run.ts |
| f approved sites | `ACT_ALLOWED_SITES`, empty by default. Host match is exact or a true subdomain, https only, no wildcards. Checked in the tool and again in the start route. In the machine the tab cannot navigate to another site | rules.ts `siteVerdict` |
| g no stealth | plain Chrome, the five window flags only, no user agent change. A visible bot check, login or code field stops the run and the human can go on in the live window. A model is asked only to pick an element when a page differs from the recipe, never supplies a value, and the machine refuses any pick whose words say send, pay, book or confirm | act-remote.ts, act-guard.ts `riskyClick`, which.ts |
| h limits | one lock for the whole site, 12 runs a day (a setting can lower it, never raise it), 240 seconds of driving per run counted in the machine, machine lifetime 16 minutes | tool.ts, rules.ts |

## Your review 1 (A1 to A10) and what I did

| # | Done | How |
|---|---|---|
| A1 | yes | every picture is taken with the guest's fields painted over, and any text on the page that repeats a guest detail too (seen on the live site: form and confirmation page). Pictures are still kept 3 days: say if you want hours |
| A2 | yes | the desktop address is returned by /api/act/state only when `stageRefusal(req)` is null. Never in a tool answer. Others get one picture a second |
| A3 | yes | summary, cancellation quotes, confirmation text and the element list for the model go through `withoutGuest` inside the machine |
| A4 | yes | the summary is read again before the click. Any change in prices, total, selection, pay now or address: no click, new summary, new 10 minutes |
| A5 | partly | `once` and the start guard are one atomic claim now. The lock still holds no run id (that needs a change in src/availability/limits.ts, not my folder) |
| A6 | yes | a model answers only for type, fill and select steps. A click step that finds no element fails |
| A7 | yes | https only inside the machine |
| A8 | yes | exact host, with or without www, in rules.ts and in the machine |
| A9 | partly | the run id is 128 bits now and is still the watch address and still in our log line `[act] start run_...`. With A1 to A3 the watch page shows no guest detail and cannot act |
| A10 | open | the owner has not decided. Huskypoint is not on the list |

Not done from your note: get_booking_run still needs no pass (the watch page and Ioan's card read it; it holds
no guest detail now), no idempotency key from the caller (one run at a time is the guard), and the summary
hash is the field compare of A4.

My own second review (a separate agent) found and I fixed: a run cancelled while its machine starts went on
and could be confirmed (now the meta is read again before the job is sent, tested), states that never ended,
and `freeTerms` reading "Free cancellation is not available" as free cancellation (tested).

## What I know is weak. Please look here first

1. **The live browser with the stage key.** A team member who opened /stage can click in the run's browser,
   including the final button, without confirm_booking_run. That is the hand over the owner asked for.
2. **The painting over is by field and by text.** A guest detail shorter than 3 letters, or one a page shows
   inside an image or a canvas, is not painted over.
3. **The daily count is not given back** when a run fails to start.
4. **`POST /api/act/run` is open to the internet.** It starts nothing without a run id and that run's 128 bit
   secret, compared in constant time, and only once. A body with a guest object but a wrong secret is dropped.
5. **`handed_over` after the final click.** If the confirmation page does not show within 25 seconds the status
   is `handed_over` and says the button was pressed. We never press again. The human has to look.
6. **The daily cap and the lock live in the shared store.** If Upstash is down the claim fails closed (no run).
7. **The model pick** (only when a recipe step finds no element): the page's control labels go to the model as
   data. A page could try to steer the pick. The pick can only be an element on that page, the value typed is
   still ours, and send or pay buttons are refused by words. A hostile approved site could still get a wrong
   field filled with a guest detail. The approved list is the real guard here.
