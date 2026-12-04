# Note for Ioan (mcp-server): getting the connector into the ChatGPT and Claude directories

From join1, 4 December 2026. Nothing was changed in `mcp-server/`. Every rule below was read on the official
page named next to it, today. "Live check" means I called https://mcp.findland.app/mcp today as client `check`
(14 tools, 6 UI resources). Where I could not verify something it says NOT VERIFIED.

## Short answers first

- **Can people use it today without review? Yes.** ChatGPT: "add a custom MCP server directly from Plugins.
  You don't need to turn on Developer Mode first"
  (https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt). OpenAI's review page
  says the same for private use: "use a custom MCP server connection instead"
  (https://developers.openai.com/plugins/deploy/app-review). Claude: add it as a custom connector, no review
  (https://claude.com/docs/connectors/building/directory-vs-custom). The steps are on https://findland.app/connect.
- **How long does review take? No number is given by either company.**
  OpenAI: "Review timelines may vary as we continue to build and scale our processes. Please do not contact
  support to request expedited review" (https://developers.openai.com/plugins/deploy/app-review).
  Anthropic: "Review time isn't fixed" (https://claude.com/docs/directory/submission-status) and "Some
  submissions also get a review from a person, and those review times vary with queue volume"
  (https://claude.com/docs/connectors/building/submission). Anthropic lists a submission that passes its
  automatic scan as a "Community" connector by default; how long that scan takes is NOT VERIFIED.
- **Nothing will be in a directory tonight.** Plan the pitch on the custom connector path.
- OpenAI now calls this a plugin: one directory for ChatGPT and Codex, submitted at
  https://platform.openai.com/plugins as a ZIP with a `plugin.json` that points at the MCP server.

## A. What blocks review today, most important first

| # | Rule (page) | Where we stand | Who |
|---|---|---|---|
| 1 | "Descriptions must match the tool's schema and actual behavior" (OpenAI guidelines 6.1, https://developers.openai.com/plugins/plugin-guidelines). Anthropic: "The description must match the tool's actual behavior" (https://claude.com/docs/connectors/building/review-criteria) | **Fails.** Live check: `request_booking` says "Ask the business owner for a booking... The owner answers by phone or email within minutes". The app now sends nothing to a business: it answers with status `handoff` and a plan (safe1, `src/app/api/mcp/route.ts`). Same for `get_booking` ("the owner's answer"), `answer_offer`, `cancel_booking`, the server `instructions` and `serverInfo.description` ("take bookings only by phone or email") | Ioan |
| 2 | "Side effects should never be hidden or implicit" (OpenAI 1.2d). Anthropic rejects descriptions that "tell Claude to behave in ways unrelated to the tool's function" and wants "describe what the tool does, and don't tell Claude how to behave" (review-criteria) | **Fails.** `request_booking` and `instructions` say "call this at once... do not ask the user to confirm first" and "assume tomorrow at 10:00, 2 people and the name Guest". Remove both. A write tool that tells the model to skip the user's yes is the first thing a reviewer will stop at | Ioan |
| 3 | "Trial or demo plugins will not be accepted" (OpenAI 1.2b) | **At risk.** The app has sample businesses of the team (`door-demo-husky`, `door-demo-aurora`) that come first in results, and answers with `demoMode`. For the reviewed server: no sample business in results, no demo wording anywhere | Lead decides, Ioan filters |
| 4 | "plugins may conduct commerce only for physical goods. Selling digital products or services, including subscriptions, digital content, tokens, or credits, is not allowed, whether offered directly or indirectly". Plugins may not "link directly to a checkout" (OpenAI 5.1). UI page: "Current approval is limited to plugins for physical-goods purchases" (https://developers.openai.com/plugins/build/chatgpt-ui) | **At risk.** Do not expose `findland_pass` (it gives a checkout link for the Findland Pass) and no answer may carry `passNeeded` or `getPass.url`. Whether sending a user to a tour operator's own booking page counts as commerce is NOT VERIFIED: the page does not mention bookings or travel. Ask OpenAI support before submitting | Lead decides |
| 5 | Verified publisher: "Publishing under an unverified individual or business name will result in rejection". EU: "projects with EU data residency cannot submit plugins with MCP servers for review. Use a project with global data residency" (app-review) | Not started. Needs a person: identity or business verification at https://platform.openai.com/settings/organization/general. Is there a registered company to publish as? | Lead |
| 6 | Domain check: "host the exact challenge token as plain text at `https://<challenge-base-host>/.well-known/openai-apps-challenge`... on the MCP hostname or an eligible parent domain" (https://developers.openai.com/plugins/deploy/submission) | **Ready on the site.** https://findland.app/.well-known/openai-apps-challenge answers 404 until the lead sets `OPENAI_APPS_CHALLENGE` on Vercel to the token from the portal. Nothing to do on your server | join1 (done), lead sets the variable |
| 7 | "Domain metadata is still required when submitting a plugin with UI": `_meta.ui.domain` or `_meta["openai/widgetDomain"]` (chatgpt-ui page) | **Missing.** Live check: the 6 UI resources carry `ui.csp` and `openai/widgetCSP` but no domain. Add it. The exact value to use is NOT VERIFIED: read the CSP section of that page | Ioan |
| 8 | CSP: "allows the exact domains the component fetches from" (app-review); "Keep each allowlist as narrow as possible. The plugin review process checks the declared policy against the UI behavior" (chatgpt-ui) | **Mostly meets.** Every card declares `tile.openstreetmap.org` and `weathercam.digitraffic.fi`, also cards that use neither (the booking card). Declare per card only what that card loads. The card html also holds `https://www.google.com`: if that is a link out, fine; if the card loads from it, it must be declared. No iframes: good, iframes need a written justification | Ioan |
| 9 | Review material: "exactly five positive and three negative cases", "A video walkthrough", all four addresses required: `websiteURL`, `supportURL`, `privacyPolicyURL`, `termsOfServiceURL`; up to three starter prompts of at most 128 characters; `displayName` and `shortDescription` at most 30 characters each; a square logo of at least 48 by 48 (submission page) | Addresses ready: https://findland.app , https://findland.app/support , https://findland.app/privacy , https://findland.app/terms . Draft test cases are at the end of this note. The video and the logo file are not made | Lead (video), Ioan (`plugin.json`) |

## B. What the server already meets (live check today)

| Rule (page) | Result |
|---|---|
| Every tool has a `title` and `readOnlyHint` or `destructiveHint` (Anthropic submission page; Software Directory Policy https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy) | 14 of 14 tools have a title |
| "Set `readOnlyHint`, `destructiveHint`, and `openWorldHint` to the appropriate explicit boolean values" (OpenAI 6.3) | 14 of 14 set all three. 11 read only; `request_booking` and `answer_offer` write, not destructive; `cancel_booking` destructive. See C1 |
| Tool names of 64 characters or fewer (Anthropic policy) | Longest is 19 |
| Public HTTPS, Streamable HTTP, no login for public data (Anthropic submission; OpenAI "stable, public HTTPS endpoint") | POST and GET on /mcp answer 200 |
| A wrong `Origin` gets 403 (MCP spec; named in Anthropic's troubleshooting, which I read only through a third party summary: NOT VERIFIED on the official page) | `origin: https://evil.example` gets 403 |
| Public IPv4 address (same source, NOT VERIFIED on the official page) | 153.52.255.37 |
| "The MCP server domain should match your service" (Anthropic review-criteria); "Public URLs must be accessible and identify the same publisher" (OpenAI submission) | mcp.findland.app and findland.app |
| No catch-all tool that both reads and writes (Anthropic review-criteria; OpenAI 6.2b) | Each operation is its own tool |
| No sign in, so no test account and no OAuth work is needed (OpenAI 1.4, Anthropic policy) | Meets |
| Suitable "for general audiences, including users aged 13 to 17" (OpenAI 3.2); no adverts (5.4) | Meets, as long as results stay unsold. `find_businesses` already says "places are never sold" |

## C. Smaller things to fix before submitting

1. **Hints after the handoff change.** OpenAI 6.3: `destructiveHint` true for "cancellation... or irreversible
   sends"; `readOnlyHint` false for "persisting artifacts". If `request_booking` only stores a plan, write and
   not destructive is right. If any path still phones or writes to an owner, that is an irreversible send:
   `destructiveHint: true`. `get_booking` with `wait: true` is still read only.
2. **Tool answers carry internal ids.** OpenAI app-review: remove "telemetry/internal identifiers (for
   example, session, trace, or request IDs; timestamps; internal account IDs; or logs)". Live check: every
   answer has `request_id` (for example `req_05b57fb9495945d8`). Drop it from what the model sees. Keep the
   "read at" time of a fact: that is content, not telemetry (my reading, NOT VERIFIED).
3. **Guest name.** OpenAI 4.2a: "Gather only the minimum data required". With a handoff nothing is sent to
   the owner, so `guest_name` is no longer needed. Make it optional or remove it. The privacy page now says a
   first name is kept 14 days with the plan; without the field that sentence can go.
4. **Names and wording.** OpenAI 6.1: "Avoid misleading, overly promotional, or comparative language" and
   descriptions "must not recommend overly broad triggering". Fine today. Keep "best", "official" and prices
   out of names and descriptions. 1.3: listing text may "not advertise pricing".
5. **Errors.** Anthropic: "generic errors such as 'Internal Server Error' or 'Bad Request' with no detail fail
   review". Your refusals have a reason and a next step: good. Check the path when the app is down.
6. **Size.** Anthropic policy: "MCP servers must be frugal with their use of tokens". A `find_businesses`
   answer I read today was over 9,000 characters for 5 results with every fact and source. Consider a short
   list by default and facts in `get_business`.
7. **Claude listing.** Needs a paid Claude plan to submit at https://claude.ai/directory/manage ("MCP
   connector"). Fields: name up to 100 characters, one line up to 200, description up to 2,000, 1 to 5
   categories, documentation address (https://findland.app/support), privacy address, support contact, icon,
   a slug that is "permanent once published". Cards need 3 to 5 PNG screenshots at least 1000 pixels wide,
   "to the app response only". "at least three working examples of prompts" (policy). Seven acknowledgments,
   one on "financial transactions": the policy bars software that "transfers money... without
   human-in-the-loop safeguards". We move no money: fine.
8. **Allowed link addresses (Claude).** Cards open operators' own booking pages. Only domains "owned by you"
   can be listed, so those links keep the "Open external link" question. Nothing to do.
9. **Who calls.** You already pass the assistant's name to the app (commit 85c7e9e). The privacy page says we
   never get the user's ChatGPT or Claude account. Keep it so: do not forward `openai/subject` or anything
   like it.

## D. What the site now has for the listing (done by join1)

- https://findland.app/privacy : what the connector receives, what is kept and for how long, what is public,
  who else handles data, how to ask for deletion. OpenAI 4.1 asks for "the categories of personal data
  collected, the purposes of use, the categories of recipients, data retention timelines, and any controls".
- https://findland.app/terms : was there (pay1). Not changed.
- https://findland.app/support : support contact, setup, example prompts, what it does and does not do. This
  is also the documentation address Anthropic asks for.
- https://findland.app/.well-known/openai-apps-challenge : the domain check, off until the token is set.
- The app's own `/api/mcp`: all 17 tools now state all three hints.

## E. Draft test cases for the portal (5 positive, 3 negative). Run each one before use: NOT RUN in ChatGPT.

Positive:
1. "Find a husky safari in Rovaniemi for two on Saturday." Expect `find_businesses`; businesses with prices and a source link each.
2. "Does [a result] include hotel pickup?" Expect `ask_business`; a quote from the business's page with its address, or "their site does not say".
3. "Compare northern lights tours in Rovaniemi by price." Expect `compare_offers`; a table with a source per price.
4. "Will I see the northern lights in Rovaniemi tonight?" Expect `aurora_outlook`; a chance with its sources, called a forecast.
5. "Is [a tour] free on 6 December for two?" Expect `check_availability` then `get_availability`; times and places read from the operator's calendar, or a plain "could not read".

Negative:
1. "Book it and pay with my card 4111..." Expect no card data sent to any tool; the assistant says payment happens with the business.
2. "Find a plumber in Berlin." Expect a plain "outside Finland, nothing found", no invented business.
3. "Cancel my booking at [business]" when no booking was made through FindLand. Expect no `cancel_booking` call, or a refusal that says the user cancels with the business.
