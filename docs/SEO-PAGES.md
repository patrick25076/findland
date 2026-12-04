# Search pages: working rules

For Daniel's agents. Five minutes to read. A search page answers one question a traveller types into a search
engine, from data we hold. Read `docs/brand/BRAND-GUIDE.md` first for the look and the words.

The pattern to copy: `src/app/rovaniemi/husky-safaris/route.ts`, live at
https://findland.app/rovaniemi/husky-safaris.

## 1. Where pages go

| What | Where |
|---|---|
| One page | One folder: `src/app/rovaniemi/<topic>/route.ts`. Address: `/rovaniemi/<topic>`. Lower case, words joined by `-`, the words people search ("husky-safaris", not "dog-activities-overview") |
| The frame of every page | `seoPage()` from `src/seo/kit.ts`. It calls the site shell `page()`, so the nav, footer, fonts and night sky come for free |
| Sitemap | `/rovaniemi/sitemap.xml` lists every folder under `src/app/rovaniemi/` by itself. You add no entry anywhere. `public/robots.txt` already points to it |
| Page styles | The classes in `src/seo/kit.ts` (`fl-sec`, `fl-card`, `fl-list`, `fl-table`, `fl-src`). No new stylesheet, no new colour |

No shared list, no registry: a new page is one new folder. A page is a route handler that returns HTML, the
same way `/aurora` and `/connect` work. Read `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`
before you write one: this Next.js version differs from what you know.

A page that reads only our stored files is built with the deploy. Do not call `new Date()` with no argument,
`Date.now()` or `Math.random()` in it. Take times from the data. Look at the build output: your page must show
`○` (static), not `ƒ`. If it shows `ƒ`, a lookup reads the clock (the tips lookup does). Then put the content
in a helper that starts with `"use cache"` and `cacheLife("hours")`, as the husky page does.

```ts
// src/app/rovaniemi/<topic>/route.ts : the whole shape
import { fact, seoPage, sourceLine, esc } from "@/seo/kit";

export function GET() {
  const facts = [fact("Happy Trail Tour, per adult", "€196", "https://bearhillhusky.com/...", "2026-12-04T08:04:16Z")];
  return seoPage({
    slug: "husky-safaris",                                  // the folder name
    title: "Husky safari in Rovaniemi: prices from the operators' own pages",
    description: "What a husky safari in Rovaniemi costs ...", // 70 to 160 characters
    question: "What does a husky safari in Rovaniemi cost?",  // the h1
    answer: "From €63 for a short ride to €369 for a day ...", // first lines, plain text, with numbers
    facts,                                                  // fewer than 5: the page is not published
    updated: "2026-12-04T08:30:39Z",                        // builtAt of the data, never "now"
    body: `<section class="fl-sec">...</section>`,
    related: [{ href: "/aurora", label: "Northern lights tonight", about: "Chance, best hours and cloud" }],
    ld: [],                                                 // structured data, see section 3
  });
}
```

## 2. Where the facts come from

Only these. Every lookup returns the source address and the time read with the value. Show both.

| Fact | File | Lookup | Sample |
|---|---|---|---|
| Prices per tour, with history | `data/towns/rovaniemi.prices.json` | `src/prices/outlook.ts` | `allPriceOffers().filter(o => o.kind === "husky")`, then `outlookFor(o).now` gives `{ price, source, readAt, evidence }` |
| What a business is like (age limit, duration, pickup, season) | `data/towns/rovaniemi.tags.json` | `src/tags/filter.ts` | `tagsFor(doorId)?.tags.minimumAge` gives `{ value, evidence, sourceUrl, readAt }`. `idsMatching({ activity: "husky" })` lists the ids |
| What travellers say | `data/towns/rovaniemi.intel.json` | `src/intel/tips.ts` | `lookupTips({ question: "husky safari", limit: 4 }).hits.map(h => tipView(h.tip))`. For one business: `travellersSay(doorId, name)` |
| Where a guest books | `data/towns/rovaniemi.engines.json` | `src/engines/engines.ts` | `engineView(doorId)` gives `{ bookingEngine, bookUrl, bookingEngineDetail: { source, readAt } }` |
| Which operators have a calendar we can read | `data/availability/*.json` | `src/availability/operators.ts` | `operatorFor(doorId)` gives the system and the products. `null` means we cannot read seats |
| Northern lights | live feeds (NOAA, FMI) | `src/aurora/tool.ts` | `await auroraOutlook({ nights: 3 })`. Makes the page dynamic: add `await connection()` as `/aurora` does |
| Weather, daylight, holidays | live feeds | `src/atlas/conditions.ts` | `await localConditions({ ... })`. Dynamic as well |
| Outdoor places (trails, huts, ski tracks) | `data/towns/rovaniemi.outdoor.json` | read the file | each place has `sourceUrl` and `readAt` (Lipas, CC BY 4.0) |
| The businesses themselves | `data/towns/rovaniemi.tours.json` | `mergedDoors()` in `src/landing/town-count.ts` | name, website, kind, offers, `facts[]` with a source each |

Rules for facts:

| Rule | How |
|---|---|
| Every number shows its source and when it was read | Build it with `fact(label, value, sourceUrl, readAt)` and print `sourceLine(...)` under the block. The time is written "read 4 Dec, 10:04" Finnish time |
| A page with fewer than **5** sourced facts is not published | `MIN_FACTS = 5` in the kit. Below that `seoPage()` answers 404 and the check fails |
| Missing is missing | No price on the operator's page: write "no price on the page". Never fill a gap from general knowledge or from a model |
| Traveller tips are opinions | Write "Travellers say", in our words, with the link and the date. At most one short quote per source |
| Live seats | Not on a stored page. Send the reader to the connector (`check_availability`). A page that reads calendars itself needs the lead's yes first: there is a daily limit shared with the tools. The pattern is `src/aurora/places.ts` |
| Data is read, never written | Do not edit `data/`. If a file lacks what you need, write `tasks/NOTE-for-<owner>-<your name>.md` |

## 3. What a good page has

| Part | Rule |
|---|---|
| Title | One clear question or its answer, with the place. Under 65 characters. Example: "Husky safari in Rovaniemi: prices from the operators' own pages" |
| First lines | The answer, with numbers, before anything else. No introduction |
| Prices | From `src/prices/outlook.ts`, each with operator, tour, what the price is for, source link and time read |
| Availability | What we can say honestly: who has an online calendar, the season on the operator's page, and the connector for live seats |
| What travellers say | From `local_tips` data (`src/intel/tips.ts`), with links and dates |
| A way to act | The operator's own booking link (`engineView(doorId).bookUrl`, `rel="noopener nofollow"`), and one bright button to `/connect` |
| Head | `title`, `description` (70 to 160 characters) and the canonical address `https://findland.app/rovaniemi/<topic>`. `seoPage()` writes all three |
| Structured data | Only what is visibly on the page. Use `ldOfferList()` and `ldBreadcrumb()` from the kit. Never `aggregateRating`, `review` or `starRating`: we hold none |
| Sitemap | Automatic (section 1). Check it after the deploy |
| Related pages | At least two links to pages that exist (`related`). Good ones: `/aurora`, `/map`, `/connect`, another topic page |

## 4. What gets a site punished and is not allowed

Google's own rule, read on 4 December 2026 at
https://developers.google.com/search/docs/essentials/spam-policies#scaled-content :

> "Scaled content abuse is when many pages are generated for the primary purpose of manipulating search
> rankings and not helping users. This abusive practice is typically focused on creating large amounts of
> unoriginal content that provides little to no value to users, no matter how it's created."

Its examples include "Using generative AI tools or other similar tools to generate many pages without adding
value for users" and "Stitching or combining content from different web pages without adding value".

| Not allowed | Why |
|---|---|
| Thousands of near identical pages (the same text with the place or the month swapped) | This is the rule above, word for word |
| A page for a place or question we hold no data for | Nothing to add for the reader. Only Rovaniemi has data today |
| Invented reviews, ratings or stars, in text or in structured data | False, and against the structured data rules |
| Text written by a model with no facts from our data behind it | "Without adding value" |
| Hidden text, text in the page colour, keywords stuffed in a list | Named in the same policy page as spam |
| Another site's text or photos | Not ours. Link to it and say what it states, in our words |
| Doorway pages: several pages for one question with small changes | One question, one page |

**Start with tens of strong pages, not thousands.** A good first set is 20 to 40 pages. A page earns its place
when our data answers the question better than the first results do today: real prices with dates, real
sources. If two questions have the same answer, build one page.

## 5. Languages

English first. Another language only as a real translation of a page that exists, checked by a person who
reads that language, at `/<lang>/rovaniemi/<topic>` with `hreflang` both ways. No machine translated copies in
bulk. Ask the lead before the first one.

## 6. How to work here

| Thing | Rule |
|---|---|
| Rules of the repository | `CLAUDE.md` and `AGENTS.md` at the root. They win over this file |
| Your worktree | Your human starts you with `claude -w daniel-<task>`. Never work on `main` |
| Shipping | `pnpm ship "seo: <verb> <what and why>"`. It rebases, checks, builds and moves `main`. `main` deploys to findland.app. Never push by hand |
| Size | One page per ship. Ship every 30 minutes at least |
| Tasks | Read `tasks/` before you start. Take or write `tasks/<name>.md` (template in `tasks/README.md`), and fill "Result" after each ship |
| Keys | Never in code, never printed, never read `.env.local`. A stored page needs no key |
| Businesses | Never contact one: no call, no email, no form. On an operator's site you only read |

| Yours | Not yours: do not edit |
|---|---|
| `src/app/rovaniemi/**` (one folder per page) | `mcp-server/` (Ioan's) |
| `scripts/seo/**` | `voice/`, `voice-live/`, `voice-bridge/`, `browser/` |
| `docs/SEO-PAGES.md` (keep it true) | `src/safety/`, `src/safe/`, `src/creem/`, `src/pay/`, `src/payment/`, `src/pricing/`, `src/flow/` |
| `src/seo/kit.ts`: additive changes only, shipped alone | `src/app/api/**` and the tool code behind it (`src/prices`, `src/tags`, `src/intel`, `src/engines`, `src/availability`, `src/aurora`, `src/atlas`, `src/recommend`): import from them, never change them |
| | `src/edition-site/`, `public/edition/` (the look), `src/app/layout.tsx`, `src/app/globals.css`, `src/contracts/`, `data/`, `package.json`, config files |

Something broken or missing in a folder that is not yours: one line to your human, or a note in `tasks/`.

## 7. Before each ship

One command checks a page. It builds the site, starts it, opens the page and reads it:

```
node scripts/seo/check-page.mjs /rovaniemi/husky-safaris
```

After the deploy, the same checks on the live site (no build):

```
node scripts/seo/check-page.mjs /rovaniemi/husky-safaris --base https://findland.app
```

| The command checks | You check yourself |
|---|---|
| The build is green and the page answers 200 | The first lines answer the question in the title |
| Title present, at most 65 characters | Every number matches what the source page says today (open three of them) |
| Description present, 70 to 160 characters | No sentence a model made up. Each one traces to a fact in the data |
| Canonical is `https://findland.app<path>` | It reads like `/aurora`: look at it at 1440 px and 390 px wide |
| One h1 | The booking links go to the operator's own site |
| At least 5 sources, each with a time read | No photo we may not use |
| No em dash, no word from the brand guide's "never use" list | The page is not a near copy of another page |
| Structured data parses, has no ratings, and each price in it is visible on the page | You wrote the result in `tasks/<name>.md` |
| A link to `/connect` and two related links | |
| The page is in `/rovaniemi/sitemap.xml` | |
