owner: Patrick's agent (s1)
status: done
folders: src/store
on the demo path: every step. WITHOUT THIS THE LIVE DEMO BREAKS.

## What
Today doors, bookings, holds, the log and "seen webhook" ids live in memory (`globalThis`). On Vercel each
request can land on a different copy of the app, so a booking made through the MCP server is invisible to the
owner's confirm page. Build the real Store on Upstash Redis (`@upstash/redis`, REST, works on Vercel). It
implements the same `Store` interface from `src/contracts`. Keys are prefixed `findland:`. Also move the
webhook "already seen" set and anything else kept on `globalThis` into the store.
Env names (Vercel adds them when the Upstash store is connected): `KV_REST_API_URL` and `KV_REST_API_TOKEN`,
or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: accept either pair. When neither is set, fall
back to the in-memory store and say so in `/api/health`.
If the env values are not there yet, build and test against the interface with a local fake of the REST
client, ship, and write under Result that the human still has to connect the store.

## Proof it works
A script creates a booking through one `Store` object and reads it back through a second, separate one.
On the live address: request a booking through `/api/mcp`, then open the confirm page in another browser and
see it there, five times in a row.

## Result
Done: Upstash Redis store in `src/store` (keys `findland:*`) used by every route and by `USE_REAL_STORE`, webhook seen ids in it; `src/store/proof.ts` passes on real Upstash, live `/api/health/store` says redis, and 5 of 5 bookings made through live `/api/mcp` showed on the confirm page in a separate browser. Still per instance: FakeWallet credits until `USE_REAL_CREEM` is on.
