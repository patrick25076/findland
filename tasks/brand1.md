owner: Patrick's agent (brand1)
status: done
folders: docs/brand, docs/SEO-PAGES.md, src/app/rovaniemi, src/seo, scripts/seo, one section in AGENTS.md and CLAUDE.md, one line in public/robots.txt
on the demo path: no. Asked for by the owner on 4 December so a new teammate's agents can build search pages safely

## What
Two guides for Daniel's agents (the brand as the code has it, and the working rules for search pages), one
worked example page at /rovaniemi/husky-safaris, and one command that checks a page before a ship.

## Proof it works
Open docs/brand/BRAND-GUIDE.md and docs/SEO-PAGES.md. Open https://findland.app/rovaniemi/husky-safaris.
Run `node scripts/seo/check-page.mjs /rovaniemi/husky-safaris` and see every line say ok.

## Result (4 December 2026)

Four ships: 8056e9c (take, with the three screenshots), 92e34cf (the two guides and the pointers),
adc7271 (example page, kit, sitemap, check command), and this one (page made static, this report).

What shipped:

- `docs/brand/BRAND-GUIDE.md`: the name, wordmark files, every colour token, fonts and type scale, spacing,
  corners, shadows, cards, buttons, chips, map, icons, pictures, motion, voice with do and do not pairs taken
  from the live pages. Values were read from `public/edition/*.css`, `src/edition-site/shell.ts` and from the
  computed styles of the live pages. Three screenshots in `docs/brand/reference/` (/, /aurora, /connect at 1440).
- `docs/SEO-PAGES.md`: the seven sections asked for. Google's scaled content rule is quoted word for word from
  https://developers.google.com/search/docs/essentials/spam-policies#scaled-content (read 4 December 2026).
- `AGENTS.md` and `CLAUDE.md`: one short table near the top that points to both guides and the check command.
- `src/seo/kit.ts`: `seoPage()` wraps the site shell, lists every fact with its source and time read, writes
  the structured data, and answers 404 when a page has fewer than 5 sourced facts.
- https://findland.app/rovaniemi/husky-safaris : 15 tours from 10 operators, 63 to 328 euro per adult, each
  price with its source and time read, price history, where to book, age limit and pickup where the operator's
  pages state them, five traveller tips with links. Tours whose season ended or whose page shows no price now
  are named apart and not counted.
- https://findland.app/rovaniemi/sitemap.xml : lists every folder under `src/app/rovaniemi/`. One line added
  to `public/robots.txt`.
- `scripts/seo/check-page.mjs`: one command, 20 checks.

Checks I ran:

| Check | Output |
|---|---|
| `pnpm check` (inside each `pnpm ship`) | green, four times. Build output: `○ /rovaniemi/husky-safaris 1h 1d`, `○ /rovaniemi/sitemap.xml` |
| `node scripts/seo/check-page.mjs /rovaniemi/husky-safaris` (local build) | "All checks passed.": 200, title 59 characters, description 142, canonical, one h1, 42 source pages and 91 source marks, 38 sourced facts (41 and 90 after two tips stopped naming the same site twice), no em dash, structured data parses with 15 prices all visible, link to /connect, in the sitemap |
| The same with `--base https://findland.app` after the deploy | "All checks passed." Run again after the last deploy: 41 source pages, 90 marks, 38 facts. robots.txt names the new sitemap, the sitemap has 1 page, the home page answers 200 |
| Looked at the live page in a browser at 1440 and 390 wide | Same look as /aurora. No sideways scroll at 390 (page width 390) |
| Em dash count in both guides | 0 |

Not done:

- One page only. The other pages are Daniel's.
- No seats on the page. It sends the reader to the connector, because a calendar read is true for minutes and
  the live checks have a daily limit shared with the tools.
- No hub page at `/rovaniemi` and no link to the search pages from the home page, nav or footer. The shell is
  Ioan's, so I did not touch it. Search engines find the pages through the sitemap only.
- No second language.
- Nothing is needed from `mcp-server/`, so there is no note for Ioan.

The lead must decide:

1. Is 5 the right floor for sourced facts (`MIN_FACTS` in `src/seo/kit.ts`)? The husky page has 38.
2. Ioan: may the footer get one link to the search pages (or a hub page at `/rovaniemi`)? Without an inside
   link the pages are weak for search engines.
3. Someone with the Google Search Console account should submit `https://findland.app/rovaniemi/sitemap.xml`.
4. The name: the site says FindLand, while the README, tool text and code comments often say Findland. The
   guide tells agents to write FindLand. Say if the other texts should follow.
5. For the owner of the tags data: Wild Nordic has a minimum age of 18 in `rovaniemi.tags.json`. It is shown
   with its source, but it may be the age to drive a sled, not to join. Worth a look.
6. How many pages Daniel starts with. The guide says 20 to 40.
