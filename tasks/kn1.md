owner: Patrick agent kn1
status: doing
folders: src/keenable, src/find, src/tags, scripts/keenable, data/towns/rovaniemi.tags.json, src/app/api/mcp (one block in tools.ts), one line on /stats, tasks/kn1.md, tasks/NOTE-for-mcp-server-kn1.md
on the demo path: step 2 (find_businesses), plus the connector answers strangers get on the train

## What
Keenable faster and smarter, and visible: one speed setting (KEENABLE_RPS), a bench script, every business
classified into fields an assistant can filter on, and today's Keenable work in numbers on /stats.

## Step 1: is there a "Decisions API"? (read 4 December, 15 minutes)

**Short answer: no page, endpoint or tool with that name is documented. Two documented features do the job.
Ask the Keenable person the question at the end before we build on anything else.**

What I read, all on docs.keenable.ai:

| Where I looked | What is there | "Decisions", "classify", "jev"? |
|---|---|---|
| /changelog (December and November 2026) | separate limits per kind of request, SDK 0.5.0, Time Machine, moderation, fetch of stored copies only | no |
| /api-reference (full list: search, fetch, time-machine, monitors x13, billing, usage, auth-user) and the two OpenAPI files | no endpoint beyond those | no |
| /select | SQL over web pages with SEM_MATCH (true or false per row), SEM_EXTRACT (fields per row, with checked quotes), SEM_SCORE, SEM_NORM | closest by meaning |
| /guides/fetch-with-prompt and /api-reference/fetch-post | `content.prompt` and `content.schema` on POST /v1/fetch | closest by speed |
| /products/monitors and the MCP Monitors tools | `importance` 1 to 5 and `minImportance`, only on new pages a monitor finds | no, it rates news, not our list |
| MCP tool list at https://api.keenable.ai/mcp (called tools/list, no key) | search_web_pages, fetch_page_content, get_billing. With a key also create_monitor, list_monitors, get_monitor_results, delete_monitor | no |
| full text search of all 171 docs pages for decision, classif, verdict, judg, jev | only the safety model in `moderation` and the benchmark judge | no |

The two documented features that fit "classify many results fast":

1. **Fetch with a schema**: `POST https://api.keenable.ai/v1/fetch` with `content.schema` (a JSON Schema).
   https://docs.keenable.ai/api-reference/fetch-post and https://docs.keenable.ai/guides/fetch-with-prompt
   Up to 20 pages per call, the call counts as ONE request against our limit, each page comes back with
   `structured` that matches the schema, and the schema does not change the price. At 10 requests a second
   that is up to 200 pages classified per second. Works with our key today (src/keenable/client.ts already
   calls it). This is what I use in step 3 for businesses that have their own website.
2. **SELECT**: `SEM_MATCH(content, 'predicate')` and `SEM_EXTRACT(..., evidence := 'per_field')` at
   https://select.keenable.ai/mcp, page https://docs.keenable.ai/select
   One query classifies hundreds of pages, and the quotes it returns are checked against the page. It is
   slower (seconds to minutes), has no REST endpoint for a key (MCP only), and costs $0.10 per query that
   succeeds. Good for a build script, not for a live answer. We already use it in src/compare.

My guess, marked as a guess: "Decisions API" is either SEM_MATCH in SELECT (a yes or no decision per result)
or something not public yet. I did not call any address that is not in the docs.

**The one question for the Keenable person:**
"You said to classify results with the Decisions API. I cannot find that name in docs.keenable.ai or in the
MCP tool list. What is the exact endpoint (for example POST /v1/...), where is its docs page, and does our
organisation's key have access today? If you meant SEM_MATCH in SELECT or `content.schema` on /v1/fetch,
which of the two do you recommend for 800 businesses, and is there a REST endpoint for SELECT with our key?"

Rate limit facts from https://docs.keenable.ai/rate-limits (needed for step 2):
- 10 requests a second per organisation by default, 25 after $1,000 of top ups, more by agreement.
- A fetch of up to 20 addresses counts as one request. Search, realtime search and fetch each have their own
  limit inside the organisation limit. Time Machine: 20 a second each for search and fetch.
- Over the limit: HTTP 429 with a `Retry-After` header and `retry_after_seconds` in the body. The message
  names which limit was hit.

## Step 2: speed
(in progress)

## Step 3: classification
(not started)

## Step 4: numbers on /stats
(not started)

## Result
(in progress)
