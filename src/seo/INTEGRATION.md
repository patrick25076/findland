# FindLand Lapland guides integration

Prepared adapter, not a deployed change. Copy src/seo, src/app/guides and src/app/api/seo/revalidate into the FindLand repository in its assigned task/worktree. Existing project dependencies provide Next.js and Zod. The three .mjs helpers have .d.mts declarations for TypeScript consumers.

The hub at /guides presents cheaper Lapland trip planning: flights, trains, places to stay, budget tips, local experiences and restaurants. Only real published articles become cards. The CTA links to the existing /connect route; it does not claim that FindLand currently books flights or guarantees the cheapest fare.

## Choose a content source

If FINDLAND_SANITY_PROJECT_ID and FINDLAND_SANITY_DATASET are both set, the server reads only Sanity documents with _type findlandGuide and siteId findland, using API version 2026-09-12 and the published perspective. Each document's article field must match Article v1. Additional recursive Sanity _key fields are stripped by the Zod reader. The Sixminute combination 4n7bei1t / production is refused.

Set FINDLAND_SANITY_READ_TOKEN only for a private dataset. Use a read-only token on the website; the isolated publishing worker owns write access separately. No token is sent to the browser or added to a URL. Never read or edit Sixminute's credentials for this integration.

With neither project nor dataset configured, the reader uses data/seo/articles/*.json. Partial CMS configuration fails rather than silently selecting a different content source. Configured CMS failures do not silently fall back to stale files.

Only status published articles with nonnull publishAt not later than the current time are shown. Source citations, unique slugs and article shape are validated. Cache entries use cacheLife minutes and the findland-guides cache tag.

## Revalidate after an isolated publishing batch

POST https://findland.app/api/seo/revalidate with Authorization: Bearer followed by FINDLAND_REVALIDATE_SECRET. No body is required. Success is HTTP 200 with {"revalidated":true}; invalid credentials return 401, and a missing configured secret returns 503. Only POST is exported, so other methods receive Next.js's method-not-allowed response.

The route uses timingSafeEqual for bearer-token comparison, revalidateTag with the max profile, and revalidatePath for /guides and /sitemap.xml. It does not expose a caller-controlled path. Tag revalidation uses stale-while-revalidate; success is not a guarantee that every edge cache has synchronously refreshed.

## Sitemap: choose exactly one option

File publishing can retain public/sitemap.xml and use the worker's existing deterministic sitemap updater.

For CMS publishing without rebuilds, use options/cms-sitemap/src/app/sitemap.ts as src/app/sitemap.ts. In the SAME one-time integration change, remove the existing public/sitemap.xml. Never deploy both: they claim the same /sitemap.xml route. In CMS mode, disable the file-based sitemap-update step so a later worker run cannot recreate public/sitemap.xml. The optional route preserves all six original site URLs: /, /vision, /how-it-works, /pricing, /map and /llms.txt. It adds /guides and the actual due published guide URLs. Future CMS batches then refresh the sitemap through the protected revalidation endpoint.

If another dynamic sitemap exists by integration time, merge getGuideSitemapEntries into it instead of creating a second route.

## Required verification

Run the repository's pnpm check, exercise /guides and a real article, inspect the sitemap, and verify authenticated revalidation once actual hosting access is available. The integration was prepared while the local execution host was disconnected, so no complete Next.js build or deployed verification is claimed for this updated CMS variant.

Pure contracts can be tested independently with node --test test/frontend-contract.test.mjs from this website-integration directory. Tests use mock provider responses and test-only tokens; no CMS writes or paid model calls occur.

Official references:
- https://www.sanity.io/docs/http-reference/query
- https://www.sanity.io/docs/content-lake/http-urls
- https://nextjs.org/docs/app/api-reference/functions/cacheTag
- https://nextjs.org/docs/app/api-reference/functions/revalidateTag
- https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap
