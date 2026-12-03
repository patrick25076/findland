owner: Patrick's agent (b1)
status: done
folders: src/keenable, src/doors
on the demo path: step 1

## What
The real DoorBuilder. Input: a business name and town, or a search like "husky safari Rovaniemi". It uses
Keenable search to find the business's own site, then Keenable fetch with a schema to pull: name, what it
offers, prices, opening hours, phone, email, and how it takes bookings (phone, email, form, online system).
Every value is a Fact with the page address it came from. Also read the contact page, because the phone and
email are often missing on the first page (13 of 20 in our tests). Missing stays "not found", never guessed.
READ FIRST: `~/hack-kit/notes/keenable-door-findings.md`. It has the recipe tested this morning on real
Rovaniemi operators: one search to find the site, two `site` searches to find its contact and price pages,
one fetch with a schema for all pages, merge keeping each fact's page as its source. Also the traps: missing
values arrive as `""`, `"null"`, `"unknown"` or `[]`; drop reseller domains and `cards.keenable.ai`; check
the status and retry once, because an empty answer is sometimes a hiccup; 10 requests per second for the
whole team. Time Machine is off for our account. Full docs offline: `~/hack-kit/docs/keenable/`.
All tested calls: `~/hack-kit/notes/keenable.md`. Use `KEENABLE_API_KEY` from `.env.local`.
Demo businesses must be ones where Keenable finds NO online booking tool (phone, email or "request a quote").

## Proof it works
A script builds doors for 3 real businesses and prints each fact with its source. Run it three times: the
same facts come back. Time per door is printed (target under 10 seconds). Open two of the sources by hand
and confirm the facts are really on those pages.

## Result
`KeenableDoorBuilder` in `src/doors` (client in `src/keenable`) builds real doors in 2 to 5 s (Soukan Putkihuolto: phone, Huskypoint: unknown, Polarised Tours: email). 3 runs give the same phone, email, town, booking method and sources; offer wording varies a little because a model reads the page. Phone, email, prices and hours checked by hand on 3 source pages. The app still uses FakeDoorBuilder until a5 wires this in. Proof: `pnpm dlx tsx --env-file=.env.local src/doors/prove.ts "Soukan Putkihuolto Espoo" "Huskypoint Rovaniemi" "Polarised Tours Rovaniemi"`.
