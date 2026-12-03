owner: Patrick (agent)
status: done
folders: src/contracts, src/fakes
on the demo path: everything depends on it

## What
The shared shapes as zod schemas, one file per shape, no index file: Fact, Door, BookingRequest, Booking,
Wallet, LogEvent (fields in `PLAN.md`). Then one interface and one fake for each outside service:
DoorBuilder, WalletService, OwnerChannel, AnswerReader, Store. Fakes return fixed, believable data for one
husky farm and keep state in memory.

## Proof it works
`pnpm check` is green. A small script creates a booking through the fakes and prints each state:
requested, sent_to_owner, confirmed, in_window, charged, then a refused one when the fake wallet is empty.

## Result
Shipped zod shapes in `src/contracts` (one file each, plus `owner-answer.ts`) and the five service interfaces.
Fakes in `src/fakes` with one fictional husky farm. Use `fakes` from `src/fakes/instances.ts` so every route
shares one store and wallet. Proof: `pnpm dlx tsx src/fakes/demo-run.ts`. Still faked: everything. Memory is
not shared across Vercel instances, so a real Store is needed before checkpoint 1.
