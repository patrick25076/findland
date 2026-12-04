# FindLand brand guide

For every agent that builds a page a visitor sees. Five minutes to read. Everything here was read from the
code and from the live pages on 4 December 2026. It documents what exists. The look is Ioan's: do not change
it, copy it. If something you need is not here, ask before you invent it.

Reference pages (look at these before you build):

| Page | Screenshot | Why it is the reference |
|---|---|---|
| `/` | `reference/home-1440.png` | Wordmark, serif line under it, pill buttons, night sky |
| `/aurora` | `reference/aurora-1440.png` | A page of facts: answer first, cards, every number with its source |
| `/connect` | `reference/connect-1440.png` | A short task page: one address, steps, plain words |

## 1. The name

| Where | Spelling |
|---|---|
| Wordmark, page titles, headings, every sentence a visitor reads | **FindLand** (capital F, capital L, one word) |
| Addresses | `findland.app`, `mcp.findland.app` (lower case) |
| Code comments, task files, some tool text | "Findland" also appears. It is older spelling. Do not copy it into text a visitor reads |

The wordmark says FindLand (`aria-label="FindLand"` in the SVG), so FindLand is the name. Never "Find Land",
"FINDLAND" or "Findland.app" in a sentence.

## 2. Wordmark and logo files

| File | What | Use |
|---|---|---|
| `public/edition/assets/findland.svg` | Wordmark, frost letters `#EEF2F6`, pale blue i-dot `#DDEBFF` | On the dark site. The nav shows it 93 px wide, the footer 110 px |
| `docs/brand/findland-wordmark-frost.svg` | The same wordmark, source copy | Dark backgrounds outside the site |
| `docs/brand/findland-wordmark-night.svg` | Dark letters `#0B0F17`, blue i-dot (`#5B8CE6` to `#2D5BD7`) | Light backgrounds, print |
| `docs/brand/findland-icon.svg`, `public/edition/assets/favicon-f.svg` | The F on night `#06080D` | Icon, favicon |
| `public/edition/og.jpg`, `docs/brand/findland-social.png` | 1200 x 630 link preview | Set by the shell on every page. Do not replace |
| `public/brand/wordmark-frost.png` | PNG wordmark | Email only |

Do not redraw, recolour, stretch or put the wordmark on a photo. Always give it `alt="FindLand"`.

## 3. Colour

The public site has one theme: dark (`color-scheme: dark`, theme colour `#05070c`). There is no light version
of a public page. Use the tokens by name, never a new hex value.

| Token | Value | Used for |
|---|---|---|
| `--night` | `#05070c` | Page background (a pixel night sky is drawn over it) |
| `--ink` | `#f3f4f1` | Headings, main text, the bright button |
| `--quiet` | `#adb2ae` | Labels, secondary text |
| `--line` | `#cbd2ce29` | Hairlines, card borders, row dividers |
| `--aurora` | `#bdefd9` | One strong value per card (for example "Very good") |
| `--pale` | `#e2eee8` | Pale highlights |
| `--glacier` | `#7fa8ff` | Icons, small accents |
| `--electric` | `#3d7bff` | Glow on hover |
| `--aurora-green` | `#3dffa2` | Gradient start on an active chip |
| `--glass` | `linear-gradient(160deg, rgba(22,34,60,.58), rgba(8,12,26,.5))` | Glass card fill |
| `--glass-edge` | `rgba(238,242,246,.13)` | Glass card border |
| (no token) | `#c9cfc8` lede, `#cdd3cd` body paragraphs, `#8f9aa3` source lines | Text greys the pages use |
| (no token) | border `#d9b96a66`, text `#ecd9a6` | A warning box ("this data is missing") |

The app pages built with React (`/live`, `/chat`, the owner pages) read `src/app/globals.css` instead:

| Token | Light | Dark (follows the system setting) |
|---|---|---|
| `--background` | `#ffffff` | `#0a0a0a` |
| `--foreground` | `#171717` | `#ededed` |

Search pages use the dark public look, not `globals.css`.

## 4. Type

Three fonts, served from `public/edition/assets/` (open licence, see `Font-Licenses.txt`). Add no other font.

| Token | Font | Job |
|---|---|---|
| `--display` | Bricolage (Grotesque), weight 800 | Headings and big values |
| `--text` | Newsreader, weight 400 | The one serif line under a heading, and advice sentences |
| `--ui` | Geist | Everything else: body, labels, buttons, tables |

| Role | Size and style | Class |
|---|---|---|
| Page heading | Bricolage 800, `clamp(3rem,6vw,6.4rem)`, line height .95, tracking -.045em, at most 14 characters wide. Fact pages narrow it to `clamp(2.4rem,4.6vw,4.6rem)` and 18 characters | `.page-head h1` |
| Section heading | Bricolage 800, `clamp(1.7rem,2.6vw,2.6rem)`, tracking -.03em | h2 |
| Lede | Newsreader 400, `clamp(1.1rem,1.45vw,1.5rem)`, line height 1.4, at most 40 to 60 characters wide | `.lede` |
| Body | Geist 400, 16 px, line height 1.5, at most 80 characters wide | p |
| Card label | Geist 500, .85rem, upper case, tracking .06em, `--quiet` | h3 in a card |
| Big value | Bricolage 800, 2.3rem, `--aurora` | one per card |
| Source line | Geist, .78rem, `#8f9aa3`, links underlined | under every block of facts |
| Button | Geist 570, .92rem (small: .84rem). Chip: Geist 500, .74rem | `.button`, `.chip` |

## 5. Spacing, corners, shadows

| Thing | Value |
|---|---|
| Side margin | `--edge`: `clamp(22px,6vw,104px)` |
| Content width | `.wrap`: at most 1520 px. Fact pages cap it at 1180 px |
| Top of a page | `.page-head`: `clamp(150px,17vw,230px)` above (the nav floats over it), `clamp(36px,5vw,72px)` below |
| Between sections | `clamp(40px,5vw,72px)` above and below, a `--line` hairline on top |
| Inside a card | 22 px. Between cards: 18 px. Card grid: `repeat(auto-fit,minmax(290px,1fr))` |
| Corners | Pills (buttons, nav, chips): 100 px. Glass card: 20 px. Panel card: 18 px. Address box: 14 px. Warning box: 12 px |
| Shadow | Only on glass cards: `--glass-shadow` (two thin inner lines and `0 24px 60px -28px rgba(0,0,0,.7)`). Panels have no shadow |
| Focus | `outline: 2px solid #b8d1ff; outline-offset: 4px`. Never remove it |
| Tap size | Buttons and links people tap are at least 44 px high |

## 6. Parts you reuse

| Part | How it looks | Where it comes from |
|---|---|---|
| Shell | Head tags, floating pill nav, night sky, footer | `page()` in `src/edition-site/shell.ts`. Every public page goes through it |
| Bright button | `--ink` fill, dark text `#101419`, pill, 48 px high. One per screen: the main action | `class="button bright"` |
| Ghost button | Clear with a thin border `#e4efe42b` and a 10 px blur. The second action | `class="button ghost"` |
| Quiet action | Underlined text, no box. Small actions (Copy, Close) | `class="quiet-action"` |
| Glass card | `--glass` fill, `--glass-edge` border, 20 px corners, `--glass-shadow`, 18 px blur | `.page-links a`, `.connect-steps`, `.fee-lines`, `.find-card` |
| Panel card | `#0c1116b8` fill, `--line` border, 18 px corners, 22 px inside | `.au-night` on `/aurora`, `.fl-card` on search pages |
| Fact rows | Label left in `--quiet`, value right, `--line` between rows | `dl.au-facts` on `/aurora` |
| Chip, tag | Pill, .74rem, `--line` border, grey text. Active: gradient `#3dffa2` to `#7fa8ff`, dark text | `class="chip"`, `class="chip on"` |
| Address box | `--line` border, 14 px corners, the address in Geist 500, Copy on the right | `class="mcp-url"` |
| Icons | Thin line icons, 24 x 24 grid, stroke 1.5, round ends, colour from the text. Ten exist: find, chat, answer, paid, phone, form, link, watch, map, arrow | `icon("find")` from the shell. No emoji, no icon library |

## 7. Map

| Thing | Value |
|---|---|
| Library and tiles | MapLibre GL 6.20.0 with the OpenFreeMap dark style (`https://tiles.openfreemap.org/styles/dark`). See `public/edition/map.js` |
| Marks | One small square per business, never a pin |
| Colours | Phone call `#7ff0c3`, web form `#a9c1ff`, email `#f2c46b`, online booking `#eef2f6`, not reachable `#5b6577` |

A search page links to `/map`. It does not embed a second map.

## 8. Pictures

| Allowed | Not allowed |
|---|---|
| Our own pictures and drawings (the night sky, the glass lenses, the wordmark) | Stock photos that look like they show a named operator |
| An operator's own photo, only with their written permission, with a credit line | Photos copied from an operator's site, a review site or a search result |
| A page with no photo at all. Most of our pages have none | Screenshots of other companies' sites |
| | Pictures made by a model that show a real place, animal or person as if photographed |

Every image has `width`, `height` and an `alt` that says what it shows (`alt=""` when it is decoration).

## 9. Motion

| What moves | Rule |
|---|---|
| Night sky and snow | Drawn by the shell on a canvas. A "Pause motion" button is in the footer. Do not add another background |
| Reveal on scroll | Add `data-reveal`: 14 px up and fade, .7 s, `--ease` (`cubic-bezier(.22,.74,.22,1)`) |
| Hover | Buttons lift 1 px, cards lift 2 px. .16 to .25 s |
| Reduced motion | The site stops all motion when the visitor asks for less motion. Anything you add must do the same |

No carousels, no autoplay, no text that types itself on a fact page.

## 10. Voice

Plain words. Short sentences. The answer first. Lead with what the person gets. No em dashes (the long dash,
U+2014). No "not X but Y". Numbers carry their source and the time they were read. Never a claim we cannot
source. Where we hold little, say so.

| Do (real text from the site) | Do not |
|---|---|
| "Clear from 02:00 to 05:00 and activity is high. Go north of the city lights." (`/aurora`) | "Experience the magic of the aurora tonight!" |
| "One address, no sign in, about a minute." (`/connect`) | "Seamless onboarding for your AI workflow." |
| "€3 per confirmed booking, up to €8 on big ones. Your first 5 are free." (`/`) | "Simple, transparent pricing." |
| "Kp: NOAA read 4 Dec, 11:20" under the numbers (`/aurora`) | A number with no source and no time |
| "no price on the page" when the operator shows none (`/aurora`) | A guessed price, or "from about €150" |
| "Seats are not held and can sell." (`/aurora`) | "Guaranteed availability." |
| "Sample businesses with scripted owner replies." (`/`) | Showing a demo as if it were a real booking |
| "After that, only a rough outlook." (`/aurora`) | Hiding that the data is thin |
| "Travellers say" with a link and a date | "Rated 4.9 stars" (we hold no ratings) |

| Use | Never use |
|---|---|
| business, owner, guest, traveller, assistant, booking, request | door (in text people read), marketplace, commission, platform, layer, operating system, seamless, unlock, magical, best-in-class |
| "€196 per adult", "2 hours", "4 December 2026", "11:20 Finnish time" | "affordable", "a short ride", "recently", "just now" on a stored number |

Dates and times: Finnish time (`Europe/Helsinki`), 24 hour clock, written as "4 Dec, 11:20" in a source line.
Prices: the euro sign and the number as the operator wrote it, and what it is for ("per adult").

## 11. Before you ship a page: six brand checks

1. It goes through `page()` and uses only the classes and tokens above.
2. FindLand is spelled FindLand.
3. One bright button on the first screen. Its words say what happens.
4. Every number has a source link and a time read next to it or in the source line under its block.
5. No em dash, no word from the "never use" list, no photo we may not use.
6. You looked at it at 1440 px and at 390 px wide, next to `reference/aurora-1440.png`.
