owner: Patrick's agent (cu1)
status: doing
folders: browser/, src/owner-channel/form
on the demo path: optional 10-second visual. Hard cap 90 minutes. Lowest priority of everything.

## What
A third way to deliver a booking request, for a business whose only way in is a web form: a browser fills the
form while the audience watches.
- A small service on the cloud machine (`browser/server.ts`, Playwright Chromium, already installed, ffmpeg
  too): `POST /fill` with a booking id opens the form page, fills it, submits once, and saves a before and
  after screenshot plus a short video. A `live.jpg` refreshed about twice a second lets `/live` show the
  browser working.
- One Claude call maps the booking's fields to the form's fields (CSS selectors). The VALUES always come from
  the booking, never from the model. The message says an AI assistant sent it on behalf of a guest.
- Only our own form: add a contact form to `/demo-business` and allow only that host. On any captcha or any
  other host: stop and fall back to the confirm page.
- It implements the same OwnerChannel interface, chosen per door ("how this business takes requests: form").
READ FIRST: `~/hack-kit/notes/computer-use-options.md` (tested 40-line recipe, the traps, the rules).

## Proof it works
On the cloud machine: three bookings fill and submit the demo form in under 10 seconds each, the form's
receiving page shows the right values, and the video file plays. If it is not working after 90 minutes,
write what is missing under Result and stop.

## Result
