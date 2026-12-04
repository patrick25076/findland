owner: Patrick's agent (guides1)
status: done
folders: src/seo, src/app/guides, src/app/api/seo/revalidate, data/seo/articles, public/sitemap.xml, scripts/seo, tasks, README.md; one link in src/edition-site/shell.ts (nav and footer); one line in src/safety/new-code.test.ts
on the demo path: no (a search and trust page; the demo steps are untouched)

## What
Publish the 100 travel guides Daniel prepared (seo-engine handoff) at `/guides`, in the site's own shell and brand look, with a Blog link in the navigation and footer. File mode only: no Sanity, no worker, no schedule.

## Result so far
- 97 of 100 guides are published. 3 are held back (status stays `ready`, still in `data/seo/articles/`), see below.
- `/guides` (index, count, six topic groups, cards, by-place list) and `/guides/<slug>` (title, date, reading time, body, numbered source marks, sources list with links and check dates, places and providers, related guides, one action: "Ask FindLand in your ChatGPT or Claude" to `/connect`). Both are route handlers through `page()`, so nav, footer, night sky and fonts are the site's. Phone first.
- Page title, description and canonical per page. Article structured data (Article plus BreadcrumbList) uses the same description and sources that are visible. An unknown or held slug answers a real 404 with noindex.
- Blog link: one entry in `nav()` (desktop and mobile menu) and one in the footer links.
- Sitemap: guides are in `public/sitemap.xml` (the one sitemap). `scripts/seo/guides-sitemap.mjs` rewrites that block from the files. No `src/app/sitemap.ts`, so nothing else claims `/sitemap.xml`. `src/app/rovaniemi/sitemap.xml` is untouched.
- `/api/seo/revalidate` is registered in the route inventory in `src/safety/new-code.test.ts` with its own secret `FINDLAND_REVALIDATE_SECRET` (bearer, constant time, 503 while unset). No test was weakened or skipped.
- Some stored descriptions stop in the middle of a sentence (the engine cut them at 160 characters). Cards, the lede and the meta description then use the first whole sentences of the article's own intro (`blurb()` in `src/seo/guides-html.ts`). The article text itself is not changed.
- The 100 files were copied byte for byte except `status` and `publishAt` (published ones: now minus 5 minutes, 2 seconds apart, so the order is stable). The extra `review` field in the files is stripped by the reader's schema.

## Checks run
- Handoff: `node --test .../frontend-contract.test.mjs` 6 of 6 pass. `node sites/findland/validate-ready.mjs --minimum 100` gives 100 reviewed articles, 52,964 words. Worker tests not run (not needed).
- This repo: `pnpm check` green (typecheck, 133 of 133 safety tests, build). `/guides` and `/guides/[slug]` build as route handlers.

## Content check before publishing (scripts were run from the scratchpad, nothing was sent anywhere but GETs to the source sites)
- Links: 275 distinct addresses (sources and provider sites) on 81 hosts, one request per host every 2 seconds. 262 answered 200. 13 did not: 8 pages of laplandhotels.com answered 429 (the site's rate limit, retried slower, still 429) and 1 norwegian.com page answered 403 (bot wall). Those pages exist but a robot cannot confirm them: 11 published articles contain at least one such link. Not treated as broken. They are not verified either.
- Held back (status `ready`), because a source answers HTTP 500 or 503 on two tries:
  - `10-booking-checks-before-you-pay-for-a-lapland-holiday`: kkv.fi package travel terms page, 500.
  - `lapland-holiday-packages-or-separate-bookings-what-to-compare`: two kkv.fi pages (terms, travel guarantee register), 500.
  - `restaurants-in-levi-menus-and-reservation-options`: niliporo.fi, 503 (both addresses).
  Publish them when the pages answer: set `status` to `published` and a `publishAt` in the file, then run `node scripts/seo/guides-sitemap.mjs`.
- Text: the script looked for prices, savings, percentages, ratings, visitor numbers and availability claims, Findland doing something it does not do (booking, guaranteeing a price), fewer than 3 sources, non-https links, duplicate titles and slugs. No duplicates, no non-https, none with fewer than 3 sources (the smallest has 3). Every paragraph and every business summary carries at least one source mark. Prices (for example Kilpissafaris EUR 95) sit in cited paragraphs. The script flagged 7 articles, all in the intro or "how to use" line, none for a price, rating or visitor number: 6 were words like "availability" in a disclaimer ("does not claim that a table is available"), 1 was the sentence "it does not imply that FindLand currently books flights". I read all 7 by hand: they are disclaimers, not claims, so they are published. The check is a pattern search, not a fact check: it cannot tell if a cited price still matches the source page.
- Every article that mentions FindLand does so to say it does not sell flights or guarantee a price. None says FindLand books flights.
- Read in full (10 picked at random): Luosto budget stays, Kilpisjärvi guided experiences, Rovaniemi restaurant menus, cheap flights to Rovaniemi, Inari culture and museums, Lapland in February or March, airport transfers, reindeer experiences, better travel prices checklist, Christmas in Lapland. My honest view: they are careful and well sourced, and useful as a way to compare options before you book (what to ask, what to write down, which official page to read, how each operator takes bookings). They are thin on facts. Few give a number a traveller can use (the Kilpisjärvi and reindeer ones do the most), and the generic ones (cheap flights, price checklist, Christmas, February or March) mostly say "check the live quote yourself". The structure repeats from one article to the next. They do not read like a person who has been there. They fit "how to compare" better than "where to go", and the titles that start with "Cheap" promise more than the text gives.

## Not done today (Daniel's fuller plan)
- The Sanity content store (project, dataset, read and write tokens). Content is files in the repo, so a new or changed article needs a deploy.
- The persistent worker and its schedule. Nothing researches, drafts or checks articles on its own.
- Five new articles a day. All 97 went out at once, as decided.
- Continuous research and source re-checks. Links were checked once today (4 Dec 2026), prices and opening hours in the articles can age.
- `/api/seo/revalidate` is in place but answers 503 until `FINDLAND_REVALIDATE_SECRET` is set. It is not needed in file mode.
- The 300 future topic briefs in the handoff were not copied.

## Live checks
Checked on the live site on 4 Dec 2026, about 17:30 UTC (shipped as ca4d990):
- https://findland.app/guides answers 200 and says "97 guides". The Blog link is in the navigation on https://findland.app/ (and in the footer).
- Existing pages answer 200: `/`, `/features`, `/connect`, `/live`, `/aurora`, `/map`, `/sitemap.xml`, `/rovaniemi/sitemap.xml`.
- Sitemap: `https://findland.app/sitemap.xml` has 98 guide lines (`/guides` and 97 articles). The six original entries are still there.
- Article pages checked (200, canonical equals the page address, sources list present, two JSON-LD blocks):
  - https://findland.app/guides/a-couples-trip-to-lapland-compare-stays-and-experiences (4 sources)
  - https://findland.app/guides/10-ways-to-reduce-avoidable-costs-on-a-lapland-trip (6)
  - https://findland.app/guides/taking-the-train-to-kolari-for-levi-and-yllas-transfers-and-costs (5)
  - https://findland.app/guides/lapland-in-september-planning-an-autumn-trip-budget (4)
  - https://findland.app/guides/10-booking-checks-before-you-pay-for-a-lapland-holiday is a held article: 404 as intended. (The fifth random pick landed on a held one. The Kolari page was also opened in a browser at 1440 and 390 px wide: no sideways scroll, Blog link in the nav, 5 sources listed.)
- A held article (`lapland-holiday-packages-or-separate-bookings-what-to-compare`) answers 404.
- `POST /api/seo/revalidate` with no secret: 503. `GET`: 405.
- Before shipping, the two pages were also looked at in a browser on a local build at 390 and 1440 px.
- Not done: a screenshot of every one of the 97 pages. Taking the 3 articles above as a sample, not a full proof.

status: done is set below only for the shipped part; the held 3 and the unverified 429 or 403 links are open.

## Brand pass (second round, 4 Dec 2026)
Asked by the lead: more branded and better looking. Only `src/seo/guides-html.ts` changed (styles and markup). Article words, addresses, sitemap and the 97 published are the same.
- Index: header in the display type at the home page size (eyebrow, big h1, serif lede, one bright button and a ghost one), three numbers in the aurora colour (guides, topics, source links), topic chips. A "Start here" row of three larger glass cards (first guide of flights, places to stay and local experiences). Each topic is its own section with a count pill. Cards use the brand glass card (glass fill, edge, 20 px corners, shadow, blur, lift on hover, the whole card is the link). The "By place" list stays.
- Article: reading column of 68 characters, display headings, serif intro, 17 px body at line height 1.7. A facts box under the lede with place, reading time, published date and the date the sources were checked (with the source count). Numbered source marks stay in the text. Sources in one tidy box with the check date per source. Related guides as glass cards. A glass band at the end with the bright "Ask FindLand in your ChatGPT or Claude" button to `/connect` (the same button is also in the header).
- Checked locally at 1440 and 390 px: no sideways scroll on the index and three articles. Live check is below.
