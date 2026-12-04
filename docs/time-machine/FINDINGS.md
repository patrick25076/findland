# Keenable Time Machine on the 82 Rovaniemi doors: what the kept copies support

Measured 3 December 2026, about 14:00 Finnish time, on the home page of each door in
`data/towns/rovaniemi.json`. Copies are listed with `collapse: "month"` from January 2025, so "copies" means
months with a kept copy. Task `tm2`.

## How many copies, how far back

| | Doors | Share of 82 |
|---|---|---|
| No kept copy | 2 | 2% |
| 1 copy | 9 | 11% |
| 2 or more copies | 71 | 87% |
| 3 or more copies | 63 | 77% |

- Most copies for one door: 18 (rakasrestaurant.com). Median for all 82 doors: 4.
- Time between the oldest and newest copy, for the 71 doors with 2 or more: median 7 months, longest 22.
- Only 6 of 71 reach back 12 months or more. 65 of 71 start in February 2026 or later (oldest copy by month:
  Jan 2025: 2, Feb 2025: 1, Mar 2025: 1, May 2025: 1, Jul 2025: 1, Feb to Jun 2026: 46, Jul to Oct 2026: 19).

## Oldest copy against newest copy (the 63 doors with 3 or more copies, 126 reads, $0.50)

The comparison is plain text matching on the two copies, no model. Counts are doors.

| What a guest cares about | On the oldest | On the newest | On both | Differs |
|---|---|---|---|---|
| A price in euros | 16 | 18 | 14 | 4 |
| A Finnish phone number | 14 | 18 | 12 | 0 (all 12 share a number) |
| The door's own phone number | 11 | 17 | 10 | |
| Opening hours as times | 6 | 8 | 6 | 2 |
| One of the door's offers, by its exact name | | 36 | 30 | 15 have an offer that is only on the newest |

- 16 of 63 pages are word for word the same in both copies.
- Prices: home pages rarely print them (18 of 63). The 4 that differ are sets with prices added or dropped
  (a new restaurant menu, new tours, a page rebuilt). They were not checked offer by offer, so none of them
  is a "was X, now Y" we can state.
- Phone: when a number is on both copies it is always the same number. No business changed its phone.
- Hours: 2 differ. One is real (huskypark.fi, 10:00-16:00 in January 2025, 10:00-15:15 in November 2026),
  one is noise from the matching.
- Offers only on the newest copy (15 doors): about half are pages that were nearly empty or rebuilt in the
  old copy, so "new this season" would often be wrong. The offer may also have been on a deeper page before.
- 3 pages were close to empty in one copy (under 200 characters): 2 oldest, 1 newest.

## What this supports

| Candidate | Doors it could be shown on | Verdict |
|---|---|---|
| "Price was X, now Y" | 4 at most, none confirmed | No. Home pages rarely carry prices and deep price pages have few copies |
| "New this season: ..." | 15, about half of them wrong | No. Cannot tell a new offer from a rebuilt page |
| "Open in winter only" | 6 doors have a full year of copies | No. A season needs 12 months of copies |
| "Steady business": same phone or same offers on both copies | 24 | Yes. Built |

## What was built: the steady line

A door gets the line only when all of this holds, checked on the two copies' text:
- the copies are at least 3 months apart, and
- the door's phone number is on both, or at least 2 of the door's offers are on both by their exact name.

Result on the 82 doors: 24 get a line (29%). 9 by phone, 18 by offers, 3 of them by both. The other 58 show
nothing. The line says only what the two copies show, with the months, and links both copies:
"Steady: the same phone number and 6 of its services on its home page in September 2026 and in December
2026, 3 months apart."

It appears as the optional `steady` field in `get_door` and `find_businesses`, as one line on the card, and
it breaks ties in the ranking (never ahead of a better match or a bookable door). If the door's phone or one
of the named offers changes later, the line is dropped until the copies are compared again.

Limits, said plainly: it compares two copies, not every month between them. "Same offers" means the same
names on the home page, not the same prices. A business with no line is not unsteady, we just could not show it.

## Checked by hand against both copies

`python3 scripts/time-machine/show.py <doorId>` prints the text around each match in both copies.

| Door | Line | Oldest copy | Newest copy |
|---|---|---|---|
| taksirovaniemi.fi | same phone and 3 services, July and November 2026 | "soittamalla numeroon 0600 14000", "Henkilötaksit Tilataksit Inva-autot" | the same words |
| rovanieminorthernlightstours.com | same phone and 6 services, September and December 2026 | "Call Us: +358 465 630 404", 6 tour names, for example "Guaranteed Northern Lights Tour" | the same number and the same 6 names (the page grew from 11,049 to 12,529 characters) |
| lvi-lamsa.fi | 9 services, April and November 2026 | 9 service names, for example "Huollot ja vikakorjaukset" | the same 9 names. The phone line is not claimed: the door's number 016 374 064 is only on the newest copy |
| rakasrestaurant.com | same phone, February 2025 and December 2026 | "+358 505 176 909 rakas@rakasrestaurant.com" | the same |

## Proof on the live address (3 December, after the ship)

`python3 scripts/time-machine/prove-live.py` against https://findland.app:
- `get_door` returns `steady` with the line and two source addresses for door-taksirovaniemi-fi,
  door-rovanieminorthernlightstours-com and door-lvi-lamsa-fi. Each of the 6 copy pages answers 200 and
  marks the matched phone and offer names.
- `get_door` for door-demo-business has no `steady` field: no copies were compared for it, so nothing is shown.
- Ranking: for "lämpöpumppu LVI" the bookable door is first, then the two doors with a steady line. For
  "taxi" the steady door stays last, because the line only breaks ties and the others match better.
- The card: `live-card-lvi-lamsa.png` (https://findland.app/earnings/door-lvi-lamsa-fi). One of its two
  sources: `live-copy-lvi-lamsa-oldest.png` (https://findland.app/copy/door-lvi-lamsa-fi/oldest).

Not live: the comparison ran once, at 14:00 on 3 December, for the 82 doors of the town file, and its result
is stored in the repo. A door built later gets no line until `measure.ts` and `steady.ts` run again.

## Run it again

1. `USE_REAL_KEENABLE=1 pnpm dlx tsx --env-file=.env.local scripts/time-machine/measure.ts <out.json>`
   (30 seconds. Reads are rate limited: run it twice, the second run fills the rows that got HTTP 429.)
2. `python3 scripts/time-machine/compare.py <out.json>` prints the counts above.
3. `pnpm dlx tsx scripts/time-machine/steady.ts <out.json>` writes `data/time-machine/rovaniemi-steady.json`
   and what was matched in the two copies per door in `data/time-machine/rovaniemi-matches.json` (short quotes only;
   the full copies are the businesses' own text and stay on the team's machine in `data/time-machine/private/`, not in git).
