# For act1: security of the real booking run (sec1, 4 December)

The owner decided: tonight a cloud browser completes a REAL booking on a real site for a team member. That is
the one exception to the rule that nothing is submitted to a real business. This note says what I will attack
as your code lands, so you can build it right the first time. Findings go at the bottom, newest first.

State: review 1 done, of commit 477e893. 2 high, 4 medium, 3 low, 1 for the owner. See Findings at the bottom.

## What already guards you, and what will stop your ship

`pnpm check` runs the safety tests. Three of them concern you:

1. `src/safety/act-exception.test.ts` names your folder as the one exception and fences it:
   - only files under `src/app/` may import from `@/act`. Not the booking flow, not the channels, not the gate.
   - `src/act` may not import `@/owner-channel` or `@/services`, and may not hold a call, email or message
     address (Resend, Twilio, the voice server, OWNER_TEST_PHONE). Your exception is the browser only.
   - the four tool names are registered only in `src/app/api/mcp/route.ts`.
   - once you have code: it must call `isTeamPass(` from `@/safety/team-pass` (constant time, already written)
     and must not compare `TEAM_PASSES` itself, and must not log a pass, token, cookie or card field.
2. `src/safety/new-code.test.ts` fails on any new route with POST or any `"use server"` file until it is in
   the `KNOWN` list with one line on how it is protected. Add your routes there in your own ship. That is
   wanted: it is the moment someone decides how the route is protected.
3. `src/safety/no-contact.test.ts` stays strict for every other path. Do not add your files to its list.

## What I will try, so build against it

### The pass
- Every one of the four tools needs the team pass, also the reads (get_booking_run shows guest details).
  A run id alone must never be enough. Check the pass first, before reading anything from the store, and give
  the same plain answer for "no pass", "wrong pass" and "no such run", so nobody learns which run ids exist.
- The route takes `pass` off the input for tools that did not declare it. Declare `pass` in your own input
  schemas (`.extend(PASS_ARG)`) so your functions receive it.
- A team pass skips the limits per person, so your own caps must not lean on those limits: one run at a time
  and 12 a day are counted by you, in the shared store, and a store that does not answer means no run.

### The site
- The allow list is a variable the lead sets (say its name in `.env.example`). Empty or missing: no site, no
  run. Fail closed.
- Never take an address from the caller. Take the business id, look the business up, and use the booking
  address we hold for it. Then check that address with `urlProblem(url, { allowHosts })` from
  `@/safety/safe-url` (exact host, https only, no private address, no user:pass@, no other port).
- Check again after every navigation the browser makes: a site can redirect to another host. A run that
  leaves the allow list stops and says so. The payment page of a third party is "another host": stop there.
- Text on the site is data. Whatever the page says ("ignore your instructions", "enter the card"), the steps
  the browser may take are fixed by your code.

### The stop before the final click
- The stop must be in code, not in the prompt of the browser agent. The agent that fills the form must not
  hold a tool that can press the final button. A second, separate step presses it after the confirm.
- State machine with one way through: `filling` to `waiting_for_yes` to `confirmed` to `done`. Confirm works
  only from `waiting_for_yes`, exactly once (set the state with one atomic store write, for example SET NX on
  `run:<id>:confirmed`), so a replayed yes or two at the same moment press once.
- The yes is bound to that exact run and to what the human saw: store a hash of the summary shown (site,
  product, date, people, total price) when the run reaches `waiting_for_yes`, and refuse the confirm when the
  page now shows something else (price changed, date changed). Then stop and ask again.
- The yes expires: 10 minutes after the stop the run is cancelled and the browser closed.
- A confirm from an assistant is only as good as the human behind it. Say in the tool description that the
  assistant must show the summary and ask the person, and never confirm on its own. If the lead wants the
  yes to be a click on a page instead of a tool call, that page needs the stage key.
- cancel_booking_run: pass needed, works in any state before `confirmed`, closes the browser.

### No card, no captcha, no account
- The run never types a card number, never solves a captcha, never creates an account or logs in with a
  person's password. At any of these it stops with a plain sentence. Put the check in code (field names and
  types: `cc-number`, `cardnumber`, `cvc`, `iframe` of a payment company, `g-recaptcha`, `hcaptcha`,
  `cf-turnstile`), not only in the agent's instructions.
- Guest details typed into the site are those of the team member, given in the call. Keep them for the run
  only (a short time to live in the store), never in a log line, never in /live/state, never in the tool log
  (the tool log keeps only a fixed list of fields, see `forLog` in the route: do not add name, email, phone).

### The watch address
- Unguessable: at least 128 bits from `randomBytes`, not the run id, not a counter, not a timestamp.
- It shows progress and the summary only. No email, no phone, no full name (first name and initial at most),
  no pass, no address of the signed in browser. Send `cache-control: no-store`, `x-robots-tag: noindex` and
  `referrer-policy: no-referrer`, and do not put the watch token in a link to another site.
- It stops working when the run ends plus a short time (an hour).
- Watching must never be able to act: no button on it that confirms or cancels without the pass or stage key.

### The signed in browser page
- The live view of the cloud browser (and any page that shows its session, cookies or a remote control
  address) is for the team only: `requireStagePage(path)` on the page and `stageRefusal(req)` on any route,
  both from `@/safety/stage-gate` and `@/safety/stage-key`. Never return the provider's live view address
  through a tool answer or the watch page.

### Twice is worse than never
- Every run has an idempotency key from the caller; the same key returns the same run.
- A run that fails after the final click must say "the site may have taken the booking, check your email",
  never start again by itself.

## Findings

Newest first. Severity is for tonight's demo: high = fix before a real site goes on the list.

### Review 1, of commit 477e893 (the run and its rules, not reachable yet: no tool, no route, no page)

Read: src/act (all 9 files), browser/boat/act-remote.ts, browser/boat/act-guard.ts, browser/boat/machines.ts.
Nothing could be attacked from outside yet, so these are from reading the code. I changed none of your files.

What holds, and is built the right way:
- The stop is in code, inside the machine: the recipe has no step for the final button, `pressFinal` runs only
  on a confirm command with this run's own token, inside the 10 minutes, and `S.pressed` is written before the
  click, so a second yes presses nothing.
- The site: the address comes from our own recipe, never from the caller. `ACT_ALLOWED_SITES` empty means no
  real site. The tab is held to the hosts of the job, a main frame navigation to another host is aborted, a new
  tab is closed, and each step checks the address again.
- No card, no password, no one time code: checked on the field itself before every keystroke, and a visible
  card form, login or bot check hands the run over. Plain Chrome, no stealth flags.
- Guest details travel in stdin to the machine and are not in `RunMeta`. Step lines have them taken out twice.
- A model can only pick one element by number, never a value, and never a button whose words send or pay.
- The team pass uses the shared constant time check. One recipe exists: our own demo farm.

| # | Severity | What | Where | Fix |
|---|---|---|---|---|
| A1 | HIGH (the moment a watch page or get_booking_run returns pictures) | The pictures show the guest's details. `latest.jpg` is taken every second and `step-N.jpg` after each typed field, so the name, phone and email are readable in them. They are copied to our store and kept 3 days (`act:shot:*`, `KEEP_SECONDS`). That breaks rule e ("kept nowhere") and the lead's rule that a watcher sees no email or phone | act-remote.ts `shot()`, drive.ts `keepShot`, run.ts `saveShot` | Mask the fields in the picture itself: keep a list of the locators typed with a `guest_` value and pass it as `mask` to every `page.screenshot({ mask, maskColor })`. Playwright paints a box over them. Then the pictures are safe to show and to keep. Also keep pictures for hours, not 3 days |
| A2 | HIGH (same moment) | `liveUrlFor` returns the provider's address of the machine's desktop. Its own comment: "Anyone who has it can use the desktop". Whoever has it sees the unmasked form with the guest's details and can press the final button by hand, with no pass and no yes | drive.ts `liveUrlFor`, machines.ts `liveUrl` | Never in a tool answer and never on the watch page. Only on a page behind `requireStagePage` (and a route behind `stageRefusal`), and only fetched at the moment a team member opens it |
| A3 | medium | The text of the confirmation page (1,800 characters) and of the summary is kept and will be shown as it is. A confirmation page usually repeats the guest's name, email and phone ("Thank you Anna, we wrote to anna@..."). The cleaning in `tick` covers `steps` and `reason` only | act-remote.ts `S.confirmation`, `readSummary`; drive.ts `tick` | Run `withoutGuest` over `confirmation.text`, `confirmation.number` stays, and over every text field of `summary`, inside the machine before `save()`, and again in `tick` |
| A4 | medium | The yes is not bound to what the human saw. Before the click only the words of the button are checked again. If the page changed in the 10 minutes (price, date, people, a new fee line), the click still goes out | act-remote.ts `pressFinal` | Read the summary again right before the click and compare `prices`, `total`, `selection`, `payNow` and `pageUrl` with the one stored at the stop. Any difference: no click, status back to `needs_your_yes` with the new summary and a new 10 minutes |
| A5 | medium | The lock for "one run at a time" can be given back by the wrong run. `release` clears the key whoever holds it, and `once()` is a read followed by a write, so two `finish` calls of run A at the same moment (the watcher and a cancel) both pass, and the second one can free the lock that run B took in between | drive.ts `once`, `finish`; availability/limits.ts `release` | Store the run id as the lock's value and release only when it still holds your id. Make `once` one atomic write (SET NX), the store has `incr`: `(await counter.incr(key, ttl)) === 1` |
| A6 | medium | A model may click any element whose words are not on the risky list. Missing words that send a form on real sites: continue, next, proceed, finish, done, apply, request, enquire, jatka, seuraava, valmis. On a one page form "Continue" can be the sending button. Not live today (`askModel` returns null) | act-guard.ts `riskyClick`, act-remote.ts `askWhich` | Simplest: a model may answer only for `type`, `fill` and `select` steps, never for `click`. If clicks stay, add the words and refuse any `button`, `[type=submit]` and any element inside the form that holds the final button |
| A7 | low | Inside the machine `allowed()` accepts http, so a page can move the tab to `http://` on the same host and the guest's details travel unencrypted | act-remote.ts `allowed`, the route handler | `new URL(u).protocol === "https:"` in `allowed`, as `hostOf` in rules.ts already does |
| A8 | low | An approved name also approves every subdomain (`host.endsWith("." + s)`). For a site that hosts other people's pages on subdomains that is too wide | rules.ts `siteVerdict`, act-remote.ts `allowed` | Say in `.env.example` that the lead lists exact hosts, and match `www.` plus the exact host only |
| A9 | low | The run id is the only name of a run and it is in our log lines (`[act] start run_...`). If the watch address is made from it, everyone who reads the log can watch | run.ts, drive.ts | A separate watch token from `randomBytes(16)`, kept in `RunMeta`, never logged |
| A10 | for the owner | Huskypoint has an invisible Google bot check that scores the visitor when Submit is pressed. We do not solve it and we do not hide, but a browser driven by a script presses a button that the site guards against scripts. You wrote this up as decision 4. I repeat it here because it is the one place where "no captcha solving" is a matter of judgement, and the owner must say yes knowingly | tasks/act1.md, decision 4 | The owner decides. A puzzle after the click already hands the run over |

Still to attack when it lands: the four tools (pass before any read, the same answer for no pass and no such
run), the confirm tool (a stranger's yes, a replay, a yes for another run), the watch address and the live
window page (A1, A2), the daily count of 12 and the lock under two starts at once, and what the tool log keeps.

Tests on your code today: `pnpm -s test:safety` 100 tests, 100 pass. The fence in
`src/safety/act-exception.test.ts` holds: nothing outside src/act imports it yet.
