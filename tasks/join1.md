owner: Patrick's agent (join1)
status: done
folders: src/app/connect, src/app/stats, src/stats, public/connect, public/stats, one import and one call in src/app/api/mcp/route.ts, one link on the home page and in README.md, one line on src/app/live
on the demo path: before beat 2 (the connector is added in the assistant)

## What
People on the train add the connector in under a minute from a QR code (/connect, /connect/qr), and the team
shows honest use numbers tonight (/stats, counts only, no personal data).

## Proof it works
Open https://findland.app/connect on a phone: the address copies, the steps for ChatGPT and Claude are there.
Open https://findland.app/connect/qr on a laptop: one big QR code that a phone camera reads.
Call a tool on https://findland.app/api/mcp, then open https://findland.app/stats: the count goes up by one.

## Result (4 December, all times UTC, the train is UTC+2)

Shipped, four ships: 82934b0 (take), 6bbcf29 (connect and QR, 08:05, about 30 minutes after start),
b9fc0c3 (usage counters and /stats), 7c435f7 (line on /live and the note for Ioan).

- https://findland.app/connect : the address with a Copy button on the first phone screen, steps for ChatGPT
  and Claude, five things to ask, one line that bookings this weekend are a demo answered by the team.
  Linked from the home page (step 3 of "Book for real from your chat") and from README "Try it".
- https://findland.app/connect/qr : one QR code of https://findland.app/connect that fills a laptop screen.
  The image is a static file, public/connect/qr.svg, made once with the open-source `qrcode` npm package
  (MIT). No new dependency in package.json.
- src/stats/usage.ts : `recordCall(tool, callerHash, clientName)` and `readUsage(day)` on the Upstash store.
  Keys `findland:usage:<day>` (one hash of counters: per tool, per hour, per tool and hour, per assistant) and
  `findland:usage:<day>:callers` (HyperLogLog). The caller mark is SHA-256 of the address plus the assistant
  name plus a random secret that is made once per day and deleted after 2 days. No raw address, no question,
  no name is stored or logged. Counters are deleted after 40 days.
- src/app/api/mcp/route.ts : one import, and `const POST = countCalls(handler)`. The hook reads only the tool
  name, counts after the answer is sent, and can never fail a call. Not counted: calls with the header
  `x-findland-internal`, and calls whose client name is `check`.
- https://findland.app/stats : today's numbers in plain words, read again every 15 seconds, zero states, and
  the line on what is counted. JSON at https://findland.app/stats/data .
- https://findland.app/live : one quiet line under the town facts with the same numbers.
- tasks/NOTE-for-mcp-server-join1.md : what Ioan's server must pass on.

### Sources for the menu names (read 4 December 2026)

ChatGPT:
- https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt : "add a custom MCP
  server directly from Plugins. You don't need to turn on Developer Mode first." Steps: Plugins, the plus
  button, "Add custom MCP server", a name, under "Connection" the server address, authentication, the
  checkbox "I understand and want to continue", "Create as a plugin".
- https://developers.openai.com/plugins/deploy/connect-chatgpt : the same steps, and "start a new
  conversation. Type @ in the prompt box and select the plugin."
- The older path on the same help page (Settings, Apps, Advanced settings, Developer mode, Apps, Create) is
  on /connect as the fallback line.
- The brief said "Settings, Apps and connectors, developer mode". That is the old menu. The page follows the
  help page as it reads today.

Claude:
- https://support.claude.com/en/articles/11175166 (published 1 December 2026): Customize, Connectors,
  "+ Add", "Add custom connector", name, server address, "Continue", under "Authentication" choose
  "No sign in", "Add". In a chat: the "+" button, "Connectors", turn it on. Free plans: one custom connector.
- https://claude.com/docs/connectors/custom/add-unlisted (published 3 December 2026): the same.

Not verified (said here, not on the page):
- Nobody on the team has clicked through either app with an account today. I was stopped at the first
  screen of both (see check 4). One teammate should do each once and time it before the QR goes up.
- Which ChatGPT plans can add a custom MCP server. The help page names "account and workspace policies" and
  does not say whether a free account can.
- The exact word for "no sign in" in ChatGPT's authentication step. The page says "It needs no sign in".
- Adding a connector inside the phone apps. An older Claude help page (2025) said it could not be done in
  the iOS and Android apps. /connect says "in your browser" for ChatGPT and uses a web link for Claude.
- The "Add to Claude" link that fills in the name and address is the one already used on the home page. It
  is not described on the help pages. The by-hand path is under it on /connect.

### Checks I ran, with output

1. `pnpm check` green on every ship (the ship runs it): last line each time "SHIPPED to main".
2. Five example questions, as searches on the live connector https://mcp.findland.app/mcp (client `check`):
   - northern lights tour tonight: 5 results in 2.0 s, first Kuura Aurora Tours (ours), then Polarised Tours 120 €, Royal Nordic 60 €.
   - husky safari, 2 people, Saturday 11:00: 5 results in 2.0 s, first Hankikoira Husky Farm €95 per person.
   - restaurant reindeer near the centre: 5 results in 1.3 s, first Arctic Restaurant, also Rakas Restaurant. Thin: 3 of the 5 are reindeer farms, not places to eat.
   - snowmobile tour: 5 results in 1.0 s, StayLapland from 99 €, Wild Nordic 390 € per person. Two of five print no price.
   - free outdoor activity: does NOT work on the connector. It answered with paid businesses (a 99 € snow sauna first). The app has `find_outdoor_places` but the connector does not list it. So the fifth example on /connect is a reindeer farm visit instead. See the note for Ioan.
3. QR code: decoded from a screenshot of the live page layout with jsQR: `https://findland.app/connect`.
4. The connect steps, run on the live site in a phone-sized browser (390 x 844), no account:
   - /connect loaded in 1.4 s. The Copy button is on the first screen.
   - Pressed Copy: the button said "Copied" after 0.2 s and the clipboard held `https://mcp.findland.app/mcp`.
   - Opened https://chatgpt.com/plugins : a "Just a moment..." robot check, status 403. Stopped there.
   - Pressed "Add to Claude": the same robot check on claude.ai, status 403. Stopped there.
   - So the part I could time takes under 2 seconds. The part inside each app (4 to 5 presses and one paste) is not timed.
5. Counters on a local copy without the shared store, 7 calls: expected calls +5, ChatGPT +3, Claude +1,
   other +1, callers +3, unmarked +1. Got exactly that. The two internal calls (header, client `check`) were not counted.
6. Counters on the real Upstash store, on a test day no page reads (`pnpm dlx tsx --env-file-if-exists=.env.local src/stats/proof.ts`):
   "PASS on the shared store". The first run failed (the read came back empty): fixed before the ship.
7. Live, after the deploy: /connect, /connect/qr, /stats, /stats/data and /live all answer 200. One internal
   check call to https://findland.app/api/mcp (get_door, 0.8 s): /stats/data stayed at 0 calls. /live shows the line.

## Not done

- The numbers are not yet true for real people. Every call from the public connector arrives from Ioan's
  server with no mark of who is calling. Until he passes on the three headers in the note, /stats counts the
  calls, files them all under "other assistants", and says it cannot count callers.
- The first real count on the live site (08:12) is one `aurora_outlook` call from "other": a teammate's test
  sent straight to the app without the internal header. Today's total starts 1 too high.
- "People connected today" is shown as "Different callers today". ChatGPT and Claude call from their own
  servers, so an address is not a person. The page says so.
- No end-to-end add in a real ChatGPT or Claude account (no account, robot check).

## The lead must decide

1. Ask Ioan to do item 1 of tasks/NOTE-for-mcp-server-join1.md before the QR goes up. Without it tonight's
   slide can honestly say only "N calls", not "N people" or "from ChatGPT / Claude".
2. Tell every agent: test calls carry the header `x-findland-internal: 1`, or they land in tonight's numbers.
3. Wording: keep "Different callers today", or call it "people" on the slide? I would keep "callers".
4. The line on /live costs about 20 pixels of a screen where the map is already small at 1440 x 900. To
   remove it: delete `<UsageLine />` in src/app/live/live-screen.tsx.
5. The "Add to ChatGPT" button in the site header and the hero still open the old settings address
   (Ioan's files). Suggested: point them at /connect.
6. No new Vercel variable is needed.

## Second job, 4 December: the connector as an app in ChatGPT and in the Claude directory

Shipped: 5ed216b. The full checklist with the page address for every rule is
tasks/NOTE-for-mcp-server-directory.md. Nothing in mcp-server/ was touched.

### The two answers the owner asked for

- Review time: neither company gives a number. OpenAI: "Review timelines may vary as we continue to build and
  scale our processes. Please do not contact support to request expedited review"
  (https://developers.openai.com/plugins/deploy/app-review). Anthropic: "Review time isn't fixed"
  (https://claude.com/docs/directory/submission-status).
- Live for users today without review: yes, as a custom connector in both apps, which is what /connect
  explains. OpenAI's help page: "You don't need to turn on Developer Mode first"
  (https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt). Nothing can be in
  either directory tonight.

### What I did on the site

- /privacy (pay1's page): rewrote the part "When you use the connector". It said one sentence. It now says
  what we receive, what we keep and for how long (the latest 2,000 tool calls with what was sent, a booking
  plan with the first name for 14 days, counts for 40 days), that search words can show on the public /live
  screen, how the network address is hashed, why, and who else handles data (added Railway, Keenable, boat,
  Kiwi.com). Each fact was read in the code: src/store/redis-store.ts (LOG_KEEP 2000), src/safe/plan.ts
  (PLAN_DAYS 14), src/stats/usage.ts, src/safe/limits.ts, src/app/live/live-state.ts.
- /terms: was there, reads true, not changed.
- /support: new. Contact, setup, five example questions, what it does and does not do. Also serves as the
  documentation address that Anthropic asks for.
- /.well-known/openai-apps-challenge: new, for OpenAI's domain check. Answers 404 until a token is set.
- /api/mcp: all 17 tools now state readOnlyHint, destructiveHint and openWorldHint (OpenAI guideline 6.3 asks
  for all three as explicit values). Only the annotation lines changed. I did not reword other agents' tools.
- /connect: the line "a booking request is answered by the FindLand team" was no longer true after safe1's
  change. It now says FindLand does not contact a business and takes no payment, with links to help,
  privacy and terms.

### Checks, with output

- `pnpm check` green (the ship ran it): "SHIPPED to main: 5ed216b".
- Live after the deploy: /support 200, /privacy 200, /terms 200, /connect 200, /stats 200,
  /.well-known/openai-apps-challenge 404 (right: no token set).
- Live /privacy holds "latest 2,000 tool calls", "for 14 days", "Keenable (reading business websites and
  answering a question from them)", "public tracker": 1 each.
- Live https://findland.app/api/mcp, tools/list as client `check`: 17 tools, 17 with all three hints,
  2 not read only (request_booking, cancel_booking), 1 destructive (cancel_booking).
- Live https://mcp.findland.app/mcp, read only audit: 14 tools, 14 titles, 14 with all three hints, longest
  name 19 characters, a wrong Origin gets 403, 6 UI resources with a CSP and no domain field.
- Mail records of findland.app (dns.google, type MX): none.

### Not verified

- Nobody submitted anything: no OpenAI organisation, no paid Claude plan and no identity check were available to me.
- Whether sending a user to a tour operator's booking page counts as "commerce" under OpenAI guideline 5.1.
  The page speaks of physical goods and does not mention bookings or travel.
- The exact value OpenAI wants in the UI domain field.
- Anthropic's network rules (IPv4 only, Origin) come from a third party summary of its troubleshooting page.
  I did not read that page itself.
- The eight draft test cases in the note were not run inside ChatGPT.
- That a ".well-known" address with a token set returns the token on Vercel. It returns 404 without one, as built.

### The lead must decide

1. **The support address does not work.** findland.app has no mail record, so mail to bookings@findland.app
   cannot arrive. That address is on /privacy, /terms and the pages that take money, and /terms promises a
   refund to people who write to it. Set up mail for the domain today. Until then /support shows only the
   public issue tracker. When mail works, set `SUPPORT_EMAIL_LIVE=1` on Vercel and /support shows the address too.
2. **The connector still describes the old behaviour.** It tells the assistant to "ask the business owner",
   to call "at once... do not ask the user to confirm first" and that "the owner answers by phone or email".
   The app now sends nothing to a business. Strangers on the train are being told a business was asked when
   it was not. This is item 1 and 2 of the note for Ioan and matters today, review or not.
3. **OpenAI: "Trial or demo plugins will not be accepted."** The team's sample businesses come first in
   results. For review they have to be out of the results.
4. **OpenAI allows commerce for physical goods only**, and no link to a checkout. The Findland Pass must
   stay out of the reviewed connector. Ask OpenAI whether a link to an operator's own booking page is allowed.
5. **Who publishes?** OpenAI rejects an unverified publisher and does not take a project with EU data
   residency. Someone has to do the identity or business check.
6. Variables to set on Vercel, both optional and safe without: `OPENAI_APPS_CHALLENGE` (the token from
   OpenAI's portal), `SUPPORT_EMAIL_LIVE=1` (once mail works).
7. The site footer has no links to privacy, terms and help (Ioan's file, `src/edition-site/shell.ts`).
   They are linked from /connect, /support and the pay pages.
8. The public /live screen shows the words of people's searches. The privacy page now says so. If the owner
   would rather not show them, that is a change in src/app/live.
