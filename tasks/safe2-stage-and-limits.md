owner: Ioan's agent (safe2), agreed with Patrick via Ioan on 4 Dec
status: done
folders: src/safe/ (stage-calls, limits), src/app/api/availability/route.ts, src/aurora/places.ts
on the demo path: yes (the stage booking)

## What
1. Pressing "stage calls on" again gives 30 minutes from that press (before: a second press did nothing).
2. A slow or unreachable limit store lets request_booking through (before: refused on stage). The stage switch and
   the gate still keep every real business out of reach.
3. POST /api/availability counts against the same 30-a-minute limit per caller as the connector.
4. aurora_outlook reads at most 10 operators' calendars, each check given up after 6 seconds, so a check_availability
   on the same server is not queued behind it for minutes. The system label says FareHarbor when it is.

## Result
tsx tests: src/safe/safe.test.ts, src/safe/limits.test.ts, src/aurora/aurora.test.ts (30 pass); tsc clean.
