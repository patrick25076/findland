# boat lab findings (task b3)

Measured on 3 December 2026, 11:10 to 11:25 UTC, from the cloud machine, with the team's `BOAT_API_KEY`.
Everything below was done for real unless it says "docs only". The doc pages read are saved next to this file.
All machines and the one saved snapshot made during the lab are deleted. The list was empty at the end.

## Short answer

- The key works. A boat machine starts cold in under 1 second and costs $0.036 an hour. The whole lab cost $0.006.
- The best way to fill a form on it: plain Playwright inside the machine, driving the machine's own Chrome on
  its desktop. No model call, no AI key on boat. One fill with a screen recording takes 9 seconds.
- The live view opens in a browser (first video frame after 1 second) and the recording is an MP4 that plays.
- `browser/boat/driver.ts` does all of it for one booking and deletes the machine at the end.
- Not proven yet: three fills of the form on `findland.app`. That form is not on main yet (task cu1 owns it,
  `https://findland.app/demo-business/contact` answers 404). Until then the driver stops with `needs_human (no_form)`.

## The key, the plan, the price

| Question | Answer | How I know |
| - | - | - |
| Does the key work | Yes | `GET /limits` 200 |
| Plan | $100 a month plan, active, renews 3 Jan 2027 | `GET /limits`: `sandboxPlanKey: box_100` |
| Included machine time | 10,000,000 seconds (2,778 hours at the default size), all of it left | same call |
| Limits | 300 machines at once, 30 starts a minute, 210 an hour, 840 a day | same call |
| Price | default size (4 vCPU, 8 GB) $0.036/h, small $0.018/h, large $0.072/h, per second, only while running | docs, and `GET /sandboxes/{id}/usage` showed 305 s = $0.00305 |
| Wallet | $0. Fine: use is far inside the plan | same call |
| Cost of this lab | 590 machine seconds = $0.0059 | `last24hUsageSeconds` after the lab |
| Cost of one form fill | about 12 machine seconds = $0.00012 | driver run below |

A stopped machine costs nothing for compute and keeps its disk at least 14 days. A saved snapshot is free up
to 50 on this plan, then $0.056 a day each.

## Start times (default size)

| What | Answer came back | State `ready` | First command answered |
| - | - | - | - |
| Cold start, `POST /sandboxes` | 0.46 s | 0.79 s | 0.88 s |
| Fork of a running machine, `POST /sandboxes/{id}/fork` | 0.33 s | 2.5 s | 3.1 s |
| Start from a saved snapshot, `{"from":"name"}` | 0.64 s | 2.2 s | 2.5 s |
| Resume right after a stop, `POST /sandboxes/{id}/resume` | 0.48 s | 0.58 s | 0.69 s |
| Stop, `POST /sandboxes/{id}/stop`, until state `archived` | 0.19 s | 4.0 s | |
| Save a snapshot, `POST /saved-snapshots` | 0.19 s | a start right away got `409 snapshot_not_ready`, it was ready when checked 15 s later | |

So a snapshot or a fork does not help us. A cold start (0.8 s) plus `npm i playwright-core` (0.8 s) is faster
than a start from a snapshot (2.2 s). One start was measured for each row, not an average.

The desktop (Xorg, 1920x1080) is up at the first command on a cold start, a resume and a snapshot start.
On the fork it came a moment after the first command.

## How to drive the browser

| Way | Works | Notes |
| - | - | - |
| Playwright inside the machine, headed Chrome on the desktop | Yes, this is what the driver uses | Chrome 151 and Node 24 are already there. `npm i playwright-core@1.65.2` takes 0.8 s, no browser download. Launch with `channel: "chrome"`, `headless: false`, `DISPLAY=:0`. The window shows on the desktop, so the live view and the recording show the typing. |
| The built-in computer tool by hand, `/opt/ascii/cua-driver/cua-driver call <tool>` | Not tried further | 59 tools are listed (`browser_navigate`, `browser_type`, `click` ...). A plain `call` from a command said the daemon is not running on the default socket. The docs give the socket `/run/ascii-cua/driver.sock`. Browser tools work with element refs from a page snapshot, which is more steps than Playwright for one form. |
| A prompt command, `POST /sandboxes/{id}/prompt` | Queued (202), then failed | The account's default agent is Codex. Our machines start with `noEnv: true`, so they get no AI login, and the run failed with "Codex has no OpenAI key on this sandbox". It would need an AI key passed in `env`. Not done: a model loop is slower (30 to 90 s est.) and the values must not come from a model anyway. |

`lux`, listed in the docs as preinstalled, was not on the machine.

## Watching it live, and proof

- Live view: `POST /sandboxes/{id}/desktop?theme=light` answers in 0.2 s with `desktopUrl`. Opened in a browser:
  "Connection Complete" and the first video frame 1.0 s after the stream connects, the desktop is visible.
  Add `&overlay=0` before the `#` to hide the side panel. It works in an iframe (docs only).
- The address has a token after the `#`. Open it within 10 minutes. Anyone who has it can use the desktop,
  so never log it. Ask for a new one on each page load.
- The viewer logged a few `502` on `/api/clipboard`. The picture was not affected.
- Recording: `ascii-record-desktop start <file.mp4>` and `ascii-record-desktop stop` inside the machine.
  Result: H.264, 1920x1080, 30 fps, 7.4 s, 186 KB. It plays (checked with ffprobe and by pulling a frame).
- Screenshots: Playwright's `page.screenshot` inside the machine, 25 to 32 KB each.
- Download: `GET /sandboxes/{id}/artifacts?path=<path>` 0.1 to 0.2 s per file, up to 50 MiB.
- There is also a Chrome-only stream, `POST /sandboxes/{id}/browser` (docs only, not tried).

## Form fills on boat

Our real form is not live yet, so the three timed fills ran against a copy of it served inside the machine
(same field names as the cu1 form: fullName, email, phone, service, visitDate, visitTime, people, details).

| Run | Fill plus recording | Result |
| - | - | - |
| 1 | 8.8 s | submitted, receiving page showed all six values |
| 2 | 9.1 s | same |
| 3 | 9.1 s | same |

Typing is slowed to 25 ms a key so people can watch it (about 4 s of the run, est.). The message field read
"Sent by an AI assistant (Findland) on behalf of Test Guest. ...". Email and phone were left empty on purpose.

The driver against the live site, whole run for one booking: start 0.5 s, ready 0.6 s, live view address and
Playwright install 0.8 s, open the page and record 3.9 s, download 0.2 s, delete 0.1 s. Total 5.9 s.
It stopped with `needs_human (no_form)` because the live page has no form yet. Nothing was submitted.
With the form live the total should be about 12 s (est.).

## Fills of the real form on findland.app (task w1, 3 December, 14:00 to 14:10 Finnish time)

The form is live now, and the app starts the fill itself: `POST /api/form/fill` on Vercel runs the driver after
it answers, with no service on our own machine. Times are the driver's whole run for one booking: start the
machine, live view, 3 seconds for viewers to connect, record, type, send, download the proof, delete the machine.

| Run | Started from | Typing delay | Whole run | Result |
| - | - | - | - | - |
| 1 | the app on the cloud machine | 25 ms a key | 27.5 s | sent, receiving page showed all six values |
| 2 | the app on the cloud machine | 12 ms a key | 16.4 s | same |
| 3 | findland.app (Vercel) | 12 ms a key | 18.1 s | same |
| 4 | findland.app (Vercel) | 12 ms a key | 17.7 s | same, then the owner confirmed with the link from the message |
| 5 | findland.app (Vercel) | 12 ms a key | 17.5 s | same. Screenshot of `/live` after it: `docs/live/form-fill-proof.png` |

Without the 3 second wait a fill is 13 to 15 s. The 9 s measured in the lab was against a copy of the form
inside the machine, without the wait. The live view works inside an iframe on `/live` (checked in a browser).
Each run kept `before.png`, `after.png` and an MP4 of 300 to 330 KB, served by `/api/form/shot`.
The machine list was empty after the runs.

## Stopping machines

- Stop (keeps the disk): `POST /sandboxes/{id}/stop`. State goes to `archived` in 4 s.
- Delete (nothing kept): `DELETE /sandboxes/{id}` with the header `X-Ascii-Confirm-Delete: <the same id>`.
  Without the header the answer is `409 delete_confirmation_required`.
- Every machine also stops by itself: `ttlSeconds` on create (default 3600, the driver sends 600).
- Check: `GET /sandboxes?limit=200` must return an empty list. `GET /saved-snapshots` too.
- The driver deletes its machine in a `finally`. If the delete fails it logs `MACHINE LEFT RUNNING <id>`.

## Exact calls

Base `https://boat.dev/api/v1`, header `Authorization: Bearer $BOAT_API_KEY`.

```
GET    /limits                                   plan, limits, hours left
POST   /sandboxes        {"type":"default","ttlSeconds":600,"noEnv":true,"labels":{"findland":"<booking id>"}}
                         header Idempotency-Key: <our id>   -> 202, sandbox.id "bx_..."
GET    /sandboxes/{id}                           poll until state is ready, idle or running
PUT    /sandboxes/{id}/files      {"path":"fill/remote-fill.mjs","content":"..."}   creates the folder too
POST   /sandboxes/{id}/commands   {"command":"...","stdin":"...","timeoutSeconds":90}  -> exitCode, stdout, stderr
POST   /sandboxes/{id}/desktop?theme=light       -> desktopUrl
GET    /sandboxes/{id}/artifacts?path=fill/video.mp4
GET    /sandboxes/{id}/usage                     seconds and dollars for this machine
POST   /sandboxes/{id}/fork | /stop | /resume
POST   /saved-snapshots  {"sandboxId":"bx_...","name":"..."}    DELETE /saved-snapshots/{name}
DELETE /sandboxes/{id}   header X-Ascii-Confirm-Delete: {id}
GET    /sandboxes?limit=200
```

Traps:
- `noEnv: true` keeps our account's secrets and AI logins out of the machine. Keep it on.
- `stdin` and `env` of a command are not saved in boat's command history. The booking's values go in `stdin`.
- A command waits 30 s by default, 600 s at most. Longer jobs need `"detached": true`.
- Paths for files and downloads must be under `/home/user` or `/tmp`.
- Some names inside the machine still say `ascii` (the old product name): `ascii-record-desktop`, `/opt/ascii`.

## What part 2 shipped

- `browser/boat/machines.ts`: the boat calls behind one interface, with a fake that needs no network.
- `browser/boat/remote-fill.mjs`: runs inside the machine. Refuses any host but the allowed one, blocks every
  request to other hosts, stops on a captcha, a login field or a missing form, matches fields by name and
  label (no model), types the booking's values, submits once.
- `browser/boat/driver.ts`: `fillFormOnBoat({ booking, outDir, onLive })`. Allowed host is fixed to
  `findland.app`. Returns the same result fields as the cu1 driver (status, submitted, reason, finalUrl,
  receivedText, files) plus the machine id, and hands the live view address to `onLive`.
  A booking that was submitted is not sent a second time by the same process.
- `browser/boat/prove.ts`: three fake bookings through the driver, then the machine list.

Still to do once the form is on `findland.app`: run `prove.ts` for the three live fills. Nothing is wired
into the app or the `/live` page. The values helper is a copy of cu1's, to be swapped for an import when cu1 lands.
