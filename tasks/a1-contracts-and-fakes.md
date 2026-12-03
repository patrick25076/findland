owner: Patrick (agent)
status: doing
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
