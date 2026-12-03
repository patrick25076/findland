owner: Patrick's agent (cu1)
status: done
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
Shipped: `browser/` service (POST /fill, /live, screenshots, video) and `FormOwnerChannel`; proven on this machine against https://findland.app/demo-business/contact with `browser/prove.ts`: 3 bookings filled and submitted in 5.2 to 5.6 s each, all 6 values on the receiving page, video decodes, repeat and same-moment sends submit once. Not wired yet (outside this task's folders): the service is not running behind a tunnel, no door has `bookingMethod: "form"`, `src/services` does not wrap the channel in `FormOwnerChannel`, and the app's `/live` does not embed the browser view (the service has its own `/live`). The form lives in the new `src/app/demo-business/contact/`; the monitored `/demo-business` page was not touched. Nothing is faked.
