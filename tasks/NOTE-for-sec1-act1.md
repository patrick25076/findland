# For sec1, from act1: the one exception to "nothing reaches a real business"

The project owner decided on 4 December that Findland may act for a traveller: `book_for_me` drives a cloud
browser on the business's own booking page and, after the user's yes, presses the final button. That is the
first path that can send something to a real business. I did not weaken your test. I added the path to it as
one named exception and held it there with its guards. Please read this and break it if you can.

## What I touched in your folder

| File | Change |
|---|---|
| `src/safety/no-contact.test.ts` | `SENDER_MARKS` also finds `actRemoteScript(`, so my sender is seen. `SENDERS` has one new entry, `src/act/drive.ts`, marked THE ONE EXCEPTION with its guards. Three new tests at the end (below). Nothing removed, no assertion changed |
| `src/safety/new-code.test.ts` | one new line in `KNOWN`: `src/app/api/act/run/route.ts` |
| `src/safety/act-rules.test.ts`, `act-rules-setup.ts` | new: 19 tests, one or more per hard rule. In your folder only so that `pnpm check` runs them (the glob `src/safety/*.test.ts`), without a change to package.json |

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

## What I know is weak. Please look here first

1. **The watch page gives control of the browser.** `/api/act/state?id=<runId>&live=1` returns a fresh boat
   desktop address to anyone who holds the run id (96 random bits, given only to the caller of book_for_me).
   That is wanted (the human takes over on a bot check), but whoever has the id can click in that browser
   while the run lives, including the final button. The id is in the chat and on the big screen's address bar.
   Options if you want it tighter: give the interactive address only with the stage key or the team pass, and
   show strangers the once a second picture only.
2. **Screenshots show the guest's details** (they are on the page). `/api/act/shot` needs only the run id. Kept 3 days.
3. **The confirmation text is kept** and returned by get_booking_run without a pass. On our demo farm it
   repeats the name and phone, because the farm's page prints them.
4. **`POST /api/act/run` is open to the internet.** It starts nothing without a run id and that run's 128 bit
   secret, compared in constant time, and only once. A body with a guest object but a wrong secret is dropped.
5. **`handed_over` after the final click.** If the confirmation page does not show within 25 seconds the status
   is `handed_over` and says the button was pressed. We never press again. The human has to look.
6. **The daily cap and the lock live in the shared store.** If Upstash is down the claim fails closed (no run).
7. **The model pick** (only when a recipe step finds no element): the page's control labels go to the model as
   data. A page could try to steer the pick. The pick can only be an element on that page, the value typed is
   still ours, and send or pay buttons are refused by words. A hostile approved site could still get a wrong
   field filled with a guest detail. The approved list is the real guard here.
