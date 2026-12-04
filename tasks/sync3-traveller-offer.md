owner: Ioan's agent (sync3)
status: done
folders: mcp-server/ (tools.py, upstream.py, tests), src/safe/limits.ts (one comment)
on the demo path: no

## What
From the review of the app's 4 Dec morning commits:
- find_businesses, compare_offers and plan_weekend take the optional `traveller` object and pass it to the app
  (a292efb), which uses it for the order and the reasons. Nothing stored.
- check_availability takes the optional `offer` (the tour, in the business's own words), so a "choose_offer"
  answer can be followed up.
- recommend (forwarded from the app) gets 25 s like plan_weekend, not the 10 s read limit.
- src/safe/limits.ts: the comment said request_booking fails closed when the store is down; the code fails open.

## Result
make check (179, incl. test_the_traveller_and_the_tour_choice_reach_the_app).
