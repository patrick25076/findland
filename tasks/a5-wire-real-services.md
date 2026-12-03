owner: Patrick's agent (a5)
status: done
folders: src/services
on the demo path: every step (this is where fake becomes real)

## What
One place that hands out the services: `src/services/index.ts` exports `getServices()` returning the
DoorBuilder, WalletService, OwnerChannel, AnswerReader and Store. Each one is real or fake by an env value
(`USE_REAL_KEENABLE`, `USE_REAL_CREEM`, `USE_REAL_VOICE`, `USE_REAL_VERDA`, `USE_REAL_STORE`), default fake.
The MCP server, the booking flow and the pages get their services only from here, never by importing a fake
or a real one directly. A real service that throws or times out is logged and the call fails cleanly; it never
silently falls back to fake data.
Also a `/api/health` route that says, per service, real or fake and whether its key is present (never the key).

## Proof it works
`/api/health` on the live address lists all five services. Flip one env value locally and the health route
shows it changed. The demo path still runs end to end with everything on fake.

## Result
getServices() in src/services picks real or fake per USE_REAL_* (default fake, real calls logged with timeout, no fallback); live /api/health lists all five; fake demo path and real Keenable both ran via src/services/prove.ts. Still to do by their owners: MCP tools, owner pages and creem routes switch from fakes/instances to getServices(); a4, c2, s1 fill real-voice.ts, real-verda.ts, real-store.ts.
