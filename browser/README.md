# Form filler (task cu1)

For a business whose only way in is a web form: a browser opens the form, types the booking request in and
submits it once, while people watch. Written fresh during the event. Uses Playwright (Apache-2.0).

## Run it on the cloud machine

```
pnpm dlx tsx --env-file-if-exists=.env.local browser/server.ts    # port 8788
cloudflared tunnel --url http://localhost:8788                    # gives a public https address
```

Open `<address>/live` on the big screen. It shows the browser at work, refreshed every 0.4 seconds.

Set `BROWSER_AGENT_TOKEN` to the same value here and in the app whenever the service is on a public address.
Without it anyone with the address can start a fill.

To use it from the app: set `BROWSER_AGENT_URL=<address>` and wrap the owner channel:
`new FormOwnerChannel(otherChannel)` from `src/owner-channel/form/form-channel.ts`. A door with
`bookingMethod: "form"` then goes through the browser. Every other door, and every fill that stops, goes to
`otherChannel`, so the owner still gets the confirm page.

## What it does and does not do

- `POST /fill` with `{ "bookingId": "..." }` (or the door and booking themselves) fills the form at `FORM_URL`.
  `"wait": true` answers when the fill is finished. `GET /jobs/<bookingId>` gives the result later.
- It saves `before.png`, `after.png` and `video.webm` per booking, served from `/files/<bookingId>/`.
- One Claude call (Haiku 5.5) reads the form once and returns CSS selectors only. Every value typed comes
  from the booking. The message says an AI assistant sent it on behalf of the guest and carries the confirm link.
- Only one host is allowed (`FORM_ALLOWED_HOST`, default `findland.app`, https only). The browser cannot load
  or post to any other host. A captcha, a login, a redirect or a missing form stops the fill before anything
  is typed. Known gap: if the allowed host itself answered the submit with a redirect to another host, the
  browser would follow it; the fill is then reported as failed. Our own form does not redirect.
- A booking is submitted once. A second `POST /fill` for the same booking returns the first result.
- `FORM_PLANNER=fake`, or no model key, uses fixed selectors for our own demo form, so it runs without the model.

Settings: `BROWSER_AGENT_TOKEN`, `BROWSER_PORT`, `FORM_URL`, `FORM_ALLOWED_HOST`, `BROWSER_PUBLIC_URL`, `FORM_TYPE_DELAY_MS`, `APP_URL`.

## Proof

`pnpm dlx tsx --env-file-if-exists=.env.local browser/prove.ts` sends three bookings and checks each one:
under 10 seconds, the receiving page shows the booking's values, two screenshots, a video that decodes.
