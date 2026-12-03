owner: Patrick's agent (tours1)
status: done
folders: scripts/tours (new), data/towns (rovaniemi.tours*.json and rovaniemi.register.json, new files only), src/town/funnel.ts (new), src/app/live (town-file.ts, headline and legend words, state), src/app/api/town-facts (funnel added), src/tonight (same rule as the map, words), tasks, DEMO.md (mocked list)
on the demo path: the opening picture. Every tour and activity operator in Rovaniemi is a dot with offers, and the headline says how many can be booked and how.

## What
Part A. Every business in and around Rovaniemi, tours first, through Keenable in three steps:
1. Discover companies with SELECT (operator name, own website, kind of activity), one query per group of kinds,
   SEM_NORM to merge spellings. Widened at 15:00 to shops, cafes and the company register (PRH).
2. A profile for each company's own site: offers with prices, hours, phone, email, how it takes bookings, logo,
   a source page for every fact. Resellers and directories are dropped.
3. Merge into the town without duplicates (website host, then same name within 150 metres). Exact coordinates
   are kept. A claimed business is never overwritten.
A second pass asks one question of the booking or contact page, "how does a customer book", and keeps the answer
only with the sentence it rests on.

Part B. One number on /live, the map legend, the Tonight strip and /api/town-facts (`funnel`): how many
businesses can be booked through an assistant, by the rule the tools use (`reachWords`), and how each is reached.
/live keeps its look: numbers and words only.

## Proof it works
`pnpm dlx tsx scripts/tours/build.ts --apply` prints the table below. https://findland.app/api/town-facts has
`funnel`. Screenshot: `docs/live/tours1-live.png`.

## Result
Ran: `pnpm check` green in every ship (16 ships), the scripts for real, /live and /api/town-facts locally and on
https://findland.app, screenshot looked at.

Town files, before and after (businesses / with offers / with a price):
- Whole town: 375 / 177 / 111, now 846 / 644 / 386. Phone 199 to 515, email 171 to 494.
- Travel operators (tours, rentals, saunas, attractions, transfers, stays): 126 / 74 / 57, now 417 / 362 / 250.
  Target was 150 with offers, most with prices: 362 with offers, 250 of them with a price (69 %).
- Per kind, before to after: husky safari 7 to 29, reindeer farm 6 to 17, snowmobile tour 4 to 24, northern
  lights tour 5 to 34, photography tour 0 to 5, ice fishing 0 to 8, snowshoe tour 0 to 6, ice floating 0 to 1,
  horse riding 2 to 5, ski rental 6 to 12, bike rental 0 to 5, sauna 11 to 32, attraction (Santa and family) 8 to
  27, taxi 5 to 34, bus charter 0 to 8, cabin 0 to 20, igloo 0 to 10, guesthouse 22 to 36, tour guide (general
  operators) 5 to 55, restaurant 65 to 74, cafe 21 to 27, shop 3 to 45, souvenir shop 28 to 41, car repair 9 to
  24, health 0 to 15, local service 0 to 26, plumber 6 to 13, electrician 7 to 12.
- 471 new businesses and 27 updated profiles. 888 sites read, 782 gave a profile. Left out: 245 not in or near
  Rovaniemi, 39 with nothing useful (resellers, directories, empty), 7 second sites of one business, 106 unreadable.

Funnel on https://findland.app/api/town-facts at 16:20 (873 = 846 in the files + 27 doors only in the store):
- found 873. Bookable by the tools' rule 873, because demo mode turns every request into a call to the team.
- By the contacts really found: 634 reachable (183 by call, 85 by web form, 366 through their own online booking
  link), 17 email only ("more by email, coming"), 222 with no phone, form or email.
- What their own sites say: 213 take bookings only by phone (61), email (67) or a form (85); 366 have an online
  system; 294 do not say.
- The line under the headline says "Demo mode" and gives both. The legend and the Tonight strip use the same rule.

Second pass, "how they take bookings": 131 businesses with a website asked, 31 answers came with a sentence,
about 10 survived the check that the sentence is about that way of booking. Not stated went from 222 (of 375) to
290 (of 846): the share fell from 59 % to 34 %, mostly because new profiles state it. 145 of the unknown are
OpenStreetMap places with no website, so there is no page to ask.

Spot checks by hand, price on the cited page and phone on the cited page (fetched again through Keenable):
Soul of Lapland 369 EUR ok, phone ok. LKM Trade (airportbus.fi) 25 EUR ok. Aito Hotel & Spa Resort 219 EUR ok,
phone ok. Pohjolan Autokuljetus 20 EUR ok, phone ok. Arctic Lifestyle 1395 EUR ok. SkyView Igloo Resort "from
250" ok. Mrs. Santa Claus (santaclausreindeer.fi) 50 EUR ok, phone ok. PolarMax 219 EUR ok, phone ok. Arctra
1500 to 2500 EUR ok. Raitola: WRONG, the "price" was "-15%", a discount. Fixed: a price without a currency is
dropped. Six more read through SELECT: Rovaniemen Kiekko 179 EUR, Lapin Akkumaailma 131,90 EUR, Hautaustoimisto
Luoma-aho 300 EUR, Amazing Lapland 200 EUR, Varaakelkka.fi 350 EUR, Kotihifi 149 EUR: all six prices and five
phones found on the cited pages (the sixth phone page was not fetched). 15 of 16 prices right.

Keenable used, by this task's own counters: 208 SELECT queries (54 discovery, 154 profile and booking), 2,273
searches and 783 page fetches = 3,056 credits, 12.22 dollars at 0.004. SELECT's own price is not in the billing
answer, so the 208 queries are not in that sum. About 14 profile batches ran twice by my mistake (two runs at
once), so the true search count is roughly 350 higher.

Rough or missing:
- Keenable's page answers (fetch with a schema, what the door builder uses) returned "summary_failed" for every
  page from about 15:05. The first 58 profiles came from the door builder, the other 724 from the same questions
  asked through SELECT (`scripts/tours/select-profile.ts`): same facts and sources, no registered-company line.
- SELECT discovery for restaurants, wellness and trades never returned (timeouts at 6 and 9 minutes, three
  tries). Those kinds come from OpenStreetMap and the company register. Cafes and shops did return.
- Company register: 4,507 companies listed in Rovaniemi, 4,275 active, 1,508 gave a website (841 of them housing
  companies on their manager's site). Profiles were read for the 277 in lines people book (travel, food, stays,
  shops, transport, repairs, health, trades); 211 gave a profile. The count line on /live (3,663, via Aura) was
  already there from data2.
- `find_businesses` in the app still reads `data/towns/rovaniemi.json`, so assistants do not find the new
  businesses by search. One import in `src/find/fast-find.ts` would add them. Not done: it can change which
  business comes first in the demo search, and it is not my folder.
- Kinds are rough for some (a snow tubing park filed under "cabin"). 438 of the 471 new doors sit at a made-up spot near the centre because
  Nominatim did not find the name. Logos for 116 of the 471, only where the page links a file with "logo" in its name.
- The big headline number in demo mode is every found business. Owner's call whether the stage should show 873
  or 634.
