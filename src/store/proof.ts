// Proof for task s1: a booking made through one Store is read back through a second, separate Store.
// Run: pnpm dlx tsx src/store/proof.ts   (uses Upstash when its env pair is set, else a local REST stand-in)
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { RedisClient } from "@/store/redis-client";
import { MemoryRedis, redisEnv, upstashClient } from "@/store/redis-client";
import { RedisStore } from "@/store/redis-store";
import { createBookingFlow } from "@/flow/booking-flow";
import { FakeWallet } from "@/fakes/fake-wallet";
import { FakeOwnerChannel } from "@/fakes/fake-owner-channel";
import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { HUSKY_FARM_ID, huskyFarm } from "@/fakes/husky-farm";

async function main() {
  const env = redisEnv();
  const shared = new MemoryRedis();
  const client = (): RedisClient => (env ? upstashClient(env) : shared);
  console.log(`backend: ${env ? "Upstash Redis" : "local stand-in for the REST client"}`);

  const a = new RedisStore(client(), [huskyFarm]);
  const b = new RedisStore(client(), [huskyFarm]);
  const deps = { wallet: new FakeWallet(), channel: new FakeOwnerChannel(), reader: new FakeAnswerReader() };
  const flowA = createBookingFlow({ store: a, ...deps });
  const flowB = createBookingFlow({ store: b, ...deps });

  const key = `proof-${randomUUID()}`;
  const made = await flowA.request({
    doorId: HUSKY_FARM_ID,
    what: "Husky safari, 2 hours",
    when: "2026-12-04T10:00",
    partySize: 2,
    guestName: "Store proof",
    idempotencyKey: key,
  });
  console.log(`store A made booking ${made.id}: ${made.status}`);

  const seen = await b.getBooking(made.id);
  assert.ok(seen, "store B cannot see the booking");
  assert.equal(seen.status, made.status);
  assert.ok((await b.listBookings(HUSKY_FARM_ID)).some((x) => x.id === made.id));
  console.log(`store B reads it: ${seen.status}, ${seen.request.what} for ${seen.request.partySize}`);

  const again = await flowB.request({ ...made.request });
  assert.equal(again.id, made.id, "same idempotency key made a second booking");
  console.log("store B, same idempotency key: same booking, no duplicate");

  const confirmed = await flowB.answer(made.id, { kind: "yes" });
  assert.equal((await a.getBooking(made.id))?.status, confirmed.status);
  console.log(`owner answers through B: ${confirmed.status}; A sees ${confirmed.status}`);

  const logA = await a.listLog(500);
  assert.ok(logA.some((e) => e.bookingId === made.id));
  console.log(`log entries for this booking, read through A: ${logA.filter((e) => e.bookingId === made.id).length}`);

  const evt = `proof-event-${randomUUID()}`;
  assert.equal(await a.seen(evt), false);
  await a.markSeen(evt);
  assert.equal(await b.seen(evt), true);
  console.log("webhook event marked seen through A, B knows it");

  console.log("PROOF OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
