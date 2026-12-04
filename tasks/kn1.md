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

## Step 2: speed (shipped)

How src/ limited Keenable before: only the town builder had a gate (`src/town/rate-limit.ts`, fixed at 8 a
second). The live app had none: `find_businesses` spaced its sites 300 ms apart by hand and no code read
`Retry-After`. Three build scripts have their own fixed gate of 4 a second.

What changed:
- **One setting, `KEENABLE_RPS`, default 10** (`src/keenable/limit.ts`). Every Keenable request of the app
  passes one gate: search, fetch, Time Machine, ask_business, SELECT. No new variable is needed on Vercel.
- **Retry-After is respected.** On a 429 the gate reads the header, holds every Keenable request of the
  process for that long, then sends the refused one again (at most twice). The log line quotes the limit
  Keenable named.
- **The cold find sends 11 requests, not 16**: one search inside each site, not two; five pages that can
  hold facts per site, not eight with privacy and cookie pages. It answers once three businesses are built
  (plus 0.4 s for any that are nearly done) and no longer waits for the slowest site.
- **Bench script** `scripts/keenable/bench.mts`:
  `pnpm dlx tsx --env-file-if-exists=.env.local scripts/keenable/bench.mts --rates 10,25,50 --seconds 3`
  sends realtime searches straight to the API at each rate, with no gate of ours, and stops at the first
  429 with the text of the limit. `--find "query"` times one cold find, `--batch` reads 20 pages in one call.

Measured on 4 December, about 10:35 Finnish time, other agents using the same key at the same moment:

| Check | Result |
|---|---|
| Ramp, 5 a second for 3 s | 15 of 15 ok, median 248 ms |
| Ramp, 10 a second for 3 s | 29 ok, 1 refused: "your organization is limited to 10 realtime search requests per second", Retry-After 1 |
| So the limit today | **still 10 a second for the organisation. It has not been raised yet.** |
| One fetch of 20 pages | HTTP 200, 20 read, 9.8 s, counts as 1 request |
| Cold find "ice fishing trip with a guide Rovaniemi", before | **8,575 ms**, 16 requests, 5 businesses |
| Same query, after | **5,397 ms**, 12 requests (1 refused and sent again), 4 businesses |
| Cold find "pottery workshop for visitors Rovaniemi", never seen, after | 7,111 ms, 12 requests, 3 businesses |

What the numbers say: the wait is Keenable's model reading each page against our schema (3 to 7 s for the
slowest page of a site), not the request limit. A higher limit will help the builds in step 3 and the
town builder, and it removes the 1 s penalty when two agents collide. It will not make one cold find much
faster.

Not changed: `scripts/tours/build.ts`, `scripts/tours/booking-pass.ts` and `scripts/enrich/run.ts` keep
their own 4 a second (other owners' scripts, not run by the live app).

**For the lead, when Keenable confirms the new limit:** run the bench with `--rates 10,25,50,100`, then set
`KEENABLE_RPS` on Vercel to the limit the bench shows (or a little under while agents share the key).

## Step 3: classification
(not started)

## Step 4: numbers on /stats
(not started)

## Result
(in progress)
