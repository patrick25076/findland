# For act1: security of the real booking run (sec1, 4 December)

The owner decided: tonight a cloud browser completes a REAL booking on a real site for a team member. That is
the one exception to the rule that nothing is submitted to a real business. This note says what I will attack
as your code lands, so you can build it right the first time. Findings go at the bottom, newest first.

State: no code from act1 on main yet (checked 4 December). Nothing reviewed so far.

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

None yet. I review each ship of src/act as it lands and write here: severity, the request that shows it, the fix.
