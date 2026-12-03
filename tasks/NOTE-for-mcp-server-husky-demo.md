# Note for the owner of mcp-server/: the stage demo is a husky booking (from husky2, 3 December)

Nothing in `mcp-server/` was changed. Checked through https://mcp.findland.app/mcp on 3 December about 16:10.

## What already works through the connector
- `find_businesses` for "husky", "husky safari", "husky tour" and "husky farm" in Rovaniemi: Hankikoira Husky
  Farm first, then Baba Husky and Huskypoint.
- "dog sledding" and "sled dogs": the connector's own relevance step put the farm fifth, because no offer of
  the farm holds those words. The app now sends an optional `kind` on the farm
  ("husky farm: husky safaris, dog sledding with sled dogs"), which `relevance()` already reads. No change needed.

## Still leading with a plumber
- `tools.py` line 51: the example in the `query` description is `"plumber leaking pipe" or "husky safari"`.
  Please put the husky safari first.
- `tools.py` line 119: the tool description lists "plumbers, electricians, tours". Tours first would match the demo.
- `card.html` line 337: the comment's example is "Ask Koski Plumbing for the Northern lights evening tour".

## Demo mode on a real business: the connector does not say it yet
The app marks a booking on a real business with `demoMode: true` and `demoNote`, and since husky2 also with
`notice` (a full sentence, first in the app's own text result). `booking_view` passes none of them on. Worse,
for an unclaimed business it replaces "the owner" with the business name, so the chat reads "Polarised Tours
said yes" when the Findland team pressed Confirm.

What the app does about it today, without your change: `reason` on the booking now holds
"Demo mode, not a real booking: the Findland team answered, not <name>. Nothing was sent to <name>.
Contact them directly to book." (under 200 characters). `booking_view` passes `reason` on for every status,
so it is in the structured result. It is not in `say`.

Please, one change: when the booking has `demoMode: true`, start `say` with the `reason` (or `notice`) text,
keep "the owner" out of the business's name, and show the same line on the card.

## "Ask the owner" on any business (project owner, 16:10)
The app now answers `canBook: true` and `reachBy: "call"` for every real business in demo mode, and
`request_booking` is a call to the team's phone. Read in your code, not changed:
- `card.html` adds the Ask button to every card, also when `bookable` is false. Good, nothing hidden.
- `tools.py` `request_booking` refuses before the app is asked when `canBook` is not true. With the app's
  new answer that no longer happens for any business.
- `rules.check` still refuses on a claimed business's limits (party size, days, hours) before the app is
  asked. Real businesses are unclaimed today, so this does not block. If one is claimed later, it would.
- No extra field is needed for the button to work.
