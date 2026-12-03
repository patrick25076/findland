owner: Patrick's agent (tours1)
status: doing
folders: scripts/tours (new), data/towns (rovaniemi.tours.json, new file only), src/town (funnel.ts, new file only), src/app/live (town-file.ts, numbers and words only), src/app/api/town-facts (new), tasks, DEMO.md (mocked list)
on the demo path: the opening picture. Every tour and activity operator in Rovaniemi is a dot with offers, and the headline says who the product is for.

## What
Part A. Every tour and activity operator in and around Rovaniemi, through Keenable in three steps:
1. Discover companies with SELECT (operator name, own website, kind of activity), one query per group of kinds.
2. Build a profile for each operator's own site with the existing door builder. Resellers and directories are dropped.
3. Merge into the town without duplicates (website host, then name within 150 metres). Exact coordinates are
   kept. A claimed business is never overwritten.
A second pass reads the booking or contact page with one question, "how does this business take bookings",
and stores the sentence it found as evidence.

Part B. The funnel on /live and at /api/town-facts: businesses found, how many take bookings only by phone,
email or a form, how many already sell through an online system, how many are claimed and bookable now.
/live keeps its look: numbers and words only.

## Proof it works
Counts before and after per kind, the funnel numbers, ten operators checked by hand against their sites,
the Keenable credits used, a screenshot of /live.

## Result
(filled when done)
