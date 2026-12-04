owner: Patrick's agent (sec1)
status: doing
folders: src/safety (new), src/app/stage (new), one guard line in each team page, action and route that writes, tasks/sec1.md, tasks/NOTE-for-all-untrusted-text.md, tasks/NOTE-for-pay1-security.md, tasks/NOTE-for-mcp-server-sec1.md
on the demo path: the stage switch page (must still work in two clicks) and every stranger's call to the connector

## What
Security of the public connector and the site. Work as an attacker first, then fix each real hole with a test,
one ship per fix. Findings below with severity, the request that shows it, and the fix.

## THE LEAD MUST DO THIS NOW

Set one variable on Vercel (production), then redeploy: **`STAGE_KEY`**, 12 characters or more, random
(for example the output of `openssl rand -hex 16`). Until it is set, /demo-business/reset and every team
route below are CLOSED on findland.app: that is the fail closed rule you asked for. Nothing else breaks:
search, plans, availability, aurora, prices, the pass and /live all work without it.

Stage demo with the key, two clicks: open https://findland.app/demo-business/reset, the browser asks for the
key once (kept 30 days in that browser), then press "ON for 30 minutes". Do the first step on the stage
laptop before the pitch. Scripts send the key in the header `x-stage-key`.

## Findings

Severity: critical = a stranger can make a phone ring or spend our money at will. high = a stranger can change
what other users see, or burn credits. medium = leaks or abuse with a limit. low = worth knowing.

### 1. Team pages and routes that change state with no key

| # | Severity | What a stranger could do | Request that shows it (live, 4 December 08:49 UTC) | Fix | State |
|---|---|---|---|---|---|
| 1.1 | critical | Open /demo-business/reset and press "ON for 30 minutes": after that any request_booking for the husky farm rings OWNER_TEST_PHONE. Also empty or fill the demo wallets and flip the farm to "web form" | `GET /demo-business/reset` answered 200 with the switch and the buttons | Page and its three actions ask for the stage key | fixed, ship 1 |
| 1.2 | high | Reset any demo business and its wallet with one POST | `POST /api/demo/reset {"credits":-1}` answered 400 "Send { credits: 0-300 }": the body was read, no key asked | stage key | fixed, ship 1 |
| 1.3 | high | Burn Keenable credits: rebuild the demo door, re-read any business, create a Keenable monitor for any business, build a whole town of up to 20 businesses for any town name | `POST /api/keenable/refresh {}`, `/api/keenable/watch {}`, `/api/town/build {"town":"1"}` all answered 400 from the body check, no key asked | stage key on demo-door, refresh, watch, town/build | fixed, ship 1 |
| 1.4 | medium | Change the price on the demo plumber page | `POST /api/keenable/demo-price {"price":0}` answered 400 from the body check; /demo-business/edit answered 200 | stage key on the page, the action and the route (reading the price stays open) | fixed, ship 1 |
| 1.5 | medium | Create CREEM checkouts for any business id | `GET /api/creem/top-up?doorId=...` redirects to a new checkout | stage key | fixed, ship 1 |
| 1.6 | high | Owner pages of the demo businesses have no key: /claim/door-demo-husky lets anyone change how the guest pays (a stranger's own https link then shows as the farm's payment link in every assistant), limits, reach and on or off; /r/<bookingId> lets anyone with the id confirm or decline | `GET /claim/door-demo-husky` answered 200 with the howToPay field | stage key on every owner action and on the owner pages of claimed and demo businesses. The page of an unclaimed real business stays open (it only explains how to claim) | fixed, ship 2 |
| 1.7 | high | Remove any business from Findland: /owners/remove/<doorId> has one button and no check, so a script can switch off all 459 | read in code: `removeListing` in src/doors/card/actions.ts | the honest removal stays, with no login: 2 a day per address, 15 a day in total, each refusal logged. A demo business is removed only with the stage key | fixed, ship 2 |

Left open on purpose, with the reason:
- `POST /api/form/fill` and `POST /api/availability/browse`: our own server calls them. Each starts a browser
  only for a booking or check that already exists in the store in the right state, and only once. A stranger
  who calls them gains nothing they could not get from the tool itself.
- `POST /api/availability`: the "Check a date" box on every business card uses it. It gets a spend cap under point 4.
- `GET /api/creem/wallet?doorId=`: read only, credits of one business.

How ship 1 works: `src/safety/stage-key.ts` (the check, constant time, the cookie holds a hash of the key, not
the key), `src/safety/stage-gate.ts` (pages and actions), `src/app/stage/route.ts` (the page that asks once;
10 wrong tries in 10 minutes per address, then it waits). In production a missing key or one shorter than 12
characters closes everything guarded. On a developer's machine with no key it stays open.

Checks run for ship 1:
- `pnpm dlx tsx --test src/safety/stage-key.test.ts`: 6 pass, 0 fail. The last test reads the guarded files and
  fails if a guard line is removed.
- Local server with `STAGE_KEY` set: reset and edit pages answer 307 to /stage; the seven routes answer 401;
  wrong key 401 "That key is not right"; `?next=https://evil.example` is replaced by /demo-business/reset;
  right key 303 back to the reset page, which then loads; with the cookie or the header the routes read the body again (400).
- The switch action itself, pressed with curl: no cookie 303 to /stage and nothing changed; posted to the home
  page 405; with the cookie 200 and the page shows the state.

Checks run for ship 2 (owner pages and listing removal):
- `pnpm dlx tsx --test src/safety/owner-pages.test.ts`: 5 pass, 0 fail (the caps, counter down refuses, and every owner action and page carries the key check).
- Local server with `STAGE_KEY` set, no cookie: /claim/door-demo-husky, /earnings/door-demo-husky and /r/<id> send the browser to /stage and the answer holds no wallet, payment field or booking. /claim/door-huskypoint-fi (unclaimed, real) and /owners/remove/door-huskypoint-fi still load. With the cookie the owner pages load.
- Feature change: an owner who wants more than 2 listings removed in a day, or the 16th removal of the day, is not removed and the log says so. The team does it by hand.

Feature change to know about: the "Build a town" box on /live calls /api/town/build, so it now works only in
a browser that has the stage key. A stranger who tries it sees "HTTP 401".

### 4. Spend (first look, fixes to come)

| # | Severity | What | Shown by | Fix |
|---|---|---|---|---|
| 4.1 | high | The wide budget for our own public server (600 calls a minute, 300 plans a day) goes to anyone whose User-Agent starts with `findland-mcp/`, and that caller can invent a new `x-findland-caller` id per call | read in code: `callerOf` in src/safe/limits.ts | trust the public server only with a shared secret header; count per address as well | next ship |
| 4.2 | medium | The per caller count is a hash of address plus User-Agent: a new User-Agent string gives a fresh 30 a minute and 10 plans a day | same function | add a count per address alone, wide enough for a shared train network | next ship |

### 6. Data (first look)

| # | Severity | What | Shown by | Fix |
|---|---|---|---|---|
| 6.1 | medium | /hankikoira-husky-farm/received lists the last 20 form requests with name and contact to anyone | `GET` answered 200 "0 requests arrived" | the list asks for the stage key; the page a sender gets back stays | to do |
| 6.2 | medium | /live/state returns the booking in focus with the guest's name, and log lines with booking ids, to anyone | `GET /live/state` answered 200 | to check and trim | to do |
| 6.3 | low | /api/health lists the names of the key variables and which are set | `GET /api/health` | names only, no values. Leave, or put behind the key | lead decides |
| 6.4 | low | No tests run in `pnpm check` or `pnpm ship`: a test that guards a rule only fails when someone runs it | scripts/ship.mjs, package.json | lead decides: add the safety tests to `check` (about 2 seconds) | lead decides |

## Not done yet
Points 2 (addresses a caller supplies), 3 (outside text), 5 (payments review), 7 (the no contact test), and the rest of 4 and 6.

## What the lead must decide
- Set `STAGE_KEY` on Vercel now (see top).
- While "stage calls" is ON, any stranger who asks their assistant for a husky safari can make the test phone
  ring (the farm is first in the results, up to 10 requests a day each). Say if you want a cap, for example at
  most one call in flight and 6 calls per ON window.
