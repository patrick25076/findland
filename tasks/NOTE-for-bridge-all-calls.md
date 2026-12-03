# Note for bridge2 (voice-bridge/): every demo mode request is a call (from husky2, 3 December 16:15)

Nothing in `voice-bridge/`, `voice-live/` or `voice/` was changed.

1. `bridge/app.py` `place_call` answers 409 "phone calls are made only for demo businesses today" when the
   door id does not start with `door-demo`. The project owner now wants every booking request in demo mode to
   ring the test phone (app rule `DEMO_ALL_CALLS`, `src/outreach/mode.ts`). The bridge only dials its own
   `to` number, so no real business can be reached. Please lift the check when `OUTREACH_MODE` is not `live`.
   Until then a request for a real business falls back to the confirm page and the booking says `channel: link`.
2. Speed. The one real call at 16:00: request arrived 16:00:32.7, POST /calls about 33.1 (app: 0.4 s),
   `store.ts get` 33.27 to 34.60 (1.33 s, a node start), Twilio call created 35.34 (0.73 s). 2.6 s in total.
   The app now sends the facts in the POST /calls body: `call: { ok, open, status, doorId, business, what,
   partySize, when, whenSpoken, guestName }`, the same fields `store.ts get` returns. Use `body["call"]` as
   `info` when it is there and the 1.33 s wait is gone.
3. Guest name: already passed, in `booking.request.guestName` and now also in `call.guestName`.
