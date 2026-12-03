// Lists test data in the shared store and removes it. Dry run by default: nothing changes without --apply.
//
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/store-clean.ts            list only
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/store-clean.ts --apply    remove, after a backup file is written
//   ... --reset <doorId>     also put this real business's door back to unclaimed
//   ... --backup <file>      where the backup goes (default: the system temp folder)
//
// The rules:
// 1. A real business's door that a test claimed (RESET_REAL_DOORS, or --reset): back to unclaimed, facts kept.
//    Its bookings, its log lines and its CREEM test wallet go, so nothing says the owner claimed it.
// 2. Test doors (id does not start with door-, has "test" in it, no website): deleted with their bookings.
// 3. Copies of our demo business (built from our own site, id not door-demo...): deleted with their bookings.
// 4. Refused bookings whose guest name starts with "E2E": deleted, on any door.
// Doors whose id starts with door-demo are never changed. Only rule 4 can remove one of their bookings.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Redis } from "@upstash/redis";
import { isDemoDoorId } from "@/claim/guard";
import { BookingSchema, type Booking } from "@/contracts/booking";
import { DoorSchema, type Door } from "@/contracts/door";
import { CreemError, creem, testKey } from "@/creem/creem-api";
import { redisEnv } from "@/store/redis-client";

const RESET_REAL_DOORS = ["door-putkimiesrovaniemi-fi"];
const OWN_HOSTS = new Set(["findland.app", "www.findland.app", "findland-app.vercel.app"]);

const P = "findland:";
const K = {
  door: (id: string) => `${P}door:${id}`,
  doors: `${P}doors`,
  booking: (id: string) => `${P}booking:${id}`,
  bookings: `${P}bookings`,
  doorBookings: (doorId: string) => `${P}bookings:door:${doorId}`,
  receipt: (bookingId: string) => `${P}tm:receipt:${bookingId}`,
  log: `${P}log`,
};

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const valuesOf = (flag: string) => args.flatMap((a, i) => (a === flag && args[i + 1] ? [args[i + 1]] : []));

const isTestDoor = (d: Door) => !d.id.startsWith("door-") && /(^|-)test(-|$)/.test(d.id) && !d.website;
const isDemoCopy = (d: Door) => !isDemoDoorId(d.id) && !!d.website && OWN_HOSTS.has(new URL(d.website).hostname);
const isTestRefusal = (b: Booking) => b.status === "refused" && /^E2E\b/.test(b.request.guestName);

function unclaimed(d: Door): Door {
  return DoorSchema.parse({
    id: d.id,
    name: d.name,
    town: d.town,
    website: d.website,
    offers: d.offers,
    hours: d.hours,
    phone: d.phone,
    email: d.email,
    bookingMethod: d.bookingMethod,
    status: "unclaimed",
    facts: d.facts,
    pageVersion: d.pageVersion,
    pageFetchedAt: d.pageFetchedAt,
  });
}

// Same address the wallet uses to find a door's CREEM customer (src/creem/creem-wallet.ts).
const walletEmail = (doorId: string) =>
  `findland+door-${doorId.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 48)}@example.com`;

type TestWallet = { customerId: string; accounts: { id: string; balance: number }[] };

async function findWallet(doorId: string): Promise<TestWallet | null> {
  let customerId: string;
  try {
    customerId = (await creem<{ id: string }>("GET", `/v1/customers?email=${encodeURIComponent(walletEmail(doorId))}`)).data.id;
  } catch (e) {
    if (e instanceof CreemError && e.status === 404) return null;
    throw e;
  }
  const list = await creem<{ data: { id: string }[] }>(
    "GET",
    `/v1/customer-credits/accounts?customer_id=${encodeURIComponent(customerId)}`,
  );
  const accounts = [];
  for (const a of list.data.data) {
    const { data } = await creem<{ balance: string }>("GET", `/v1/customer-credits/accounts/${a.id}/balance`);
    accounts.push({ id: a.id, balance: Number.parseInt(data.balance, 10) });
  }
  return { customerId, accounts };
}

// Takes the test credits out and cuts the customer loose from the door, so the door has no wallet in CREEM.
async function removeWallet(doorId: string, w: TestWallet) {
  for (const a of w.accounts) {
    if (a.balance <= 0) continue;
    const key = `store-clean-${doorId}-${a.id}-${a.balance}`;
    await creem("POST", `/v1/customer-credits/accounts/${a.id}/debit`, {
      amount: String(a.balance),
      reference: key,
      idempotency_key: key,
    });
  }
  const started = Date.now();
  const res = await fetch("https://test-api.creem.io/v1/customers", {
    method: "PATCH",
    headers: { "x-api-key": testKey(), "content-type": "application/json", "user-agent": "findland-store-clean/1.0" },
    body: JSON.stringify({
      customer_id: w.customerId,
      email: `findland+removed-${w.customerId.toLowerCase()}@example.com`,
      name: "Removed test wallet",
      external_id: null,
      metadata: null,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  console.log(`[creem] PATCH /v1/customers ${Date.now() - started}ms ${res.ok ? "ok" : `error ${res.status}`}`);
  if (!res.ok) throw new Error(`could not cut the CREEM customer loose from ${doorId}: HTTP ${res.status}`);
}

async function main() {
  const env = redisEnv();
  if (!env) throw new Error("No shared store: set KV_REST_API_URL and KV_REST_API_TOKEN");
  const r = new Redis({ ...env, automaticDeserialization: false, signal: () => AbortSignal.timeout(10_000) });

  async function read() {
    const doorIds = await r.smembers(K.doors);
    const doorRaws = doorIds.length ? await r.mget<(string | null)[]>(...doorIds.map(K.door)) : [];
    const doors = doorRaws.filter((x): x is string => x !== null).map((x) => DoorSchema.parse(JSON.parse(x)));
    const bookingIds = await r.smembers(K.bookings);
    const bookingRaws = bookingIds.length ? await r.mget<(string | null)[]>(...bookingIds.map(K.booking)) : [];
    const bookings = bookingRaws.filter((x): x is string => x !== null).map((x) => BookingSchema.parse(JSON.parse(x)));
    const log = await r.lrange<string>(K.log, 0, -1);
    return { doors, bookings, log };
  }

  function counts(s: Awaited<ReturnType<typeof read>>, watch: string[]) {
    const by = (doorId: string) => s.bookings.filter((b) => b.doorId === doorId).length;
    return {
      doors: s.doors.length,
      doorsNotUnclaimed: s.doors.filter((d) => d.status !== "unclaimed").map((d) => `${d.id} (${d.status})`),
      bookings: s.bookings.length,
      refusedE2E: s.bookings.filter(isTestRefusal).length,
      logLines: s.log.length,
      perDoor: Object.fromEntries(
        watch.map((id) => [
          id,
          {
            status: s.doors.find((d) => d.id === id)?.status ?? "no such door",
            bookings: by(id),
            logLines: s.log.filter((l) => (JSON.parse(l) as { doorId?: string }).doorId === id).length,
          },
        ]),
      ),
    };
  }

  const before = await read();
  const resetIds = [...new Set([...RESET_REAL_DOORS, ...valuesOf("--reset")])];
  for (const id of resetIds) if (isDemoDoorId(id)) throw new Error(`${id} is a demo door: this script never changes it`);

  const creemOn = Boolean(process.env.CREEM_TEST_API_KEY);
  const wallets = new Map<string, TestWallet | null>();
  if (creemOn) for (const id of resetIds) wallets.set(id, await findWallet(id));
  // A door already back to unclaimed, with no bookings and no credits, is left alone. (The app opens an
  // empty CREEM customer for any door someone looks at, so an empty wallet alone is not test data.)
  const creditsOf = (id: string) => (wallets.get(id)?.accounts ?? []).reduce((n, a) => n + a.balance, 0);
  const toReset = before.doors.filter(
    (d) =>
      resetIds.includes(d.id) &&
      (d.status !== "unclaimed" || creditsOf(d.id) > 0 || before.bookings.some((b) => b.doorId === d.id)),
  );
  const toDelete = before.doors.filter((d) => !resetIds.includes(d.id) && !isDemoDoorId(d.id) && (isTestDoor(d) || isDemoCopy(d)));
  const emptied = new Set([...toReset, ...toDelete].map((d) => d.id));
  const bookingsGone = before.bookings.filter((b) => emptied.has(b.doorId) || isTestRefusal(b));
  const logGone = before.log.filter((l) => toReset.some((d) => d.id === (JSON.parse(l) as { doorId?: string }).doorId));

  const watch = [...new Set([...resetIds, ...toDelete.map((d) => d.id), "door-demo-business"])];
  console.log(`\nShared store: ${apply ? "APPLY" : "DRY RUN (nothing changes, add --apply)"}`);
  console.log("\nBEFORE", JSON.stringify(counts(before, watch), null, 2));

  console.log("\nPLAN");
  for (const d of toReset) {
    const w = wallets.get(d.id);
    const credits = creditsOf(d.id);
    console.log(
      `  reset to unclaimed: ${d.id} "${d.name}" (now ${d.status}), keeps ${d.facts.length} facts and ${d.offers.length} offers` +
        (d.monitorId ? `, drops Keenable monitor ${d.monitorId} (stop it at Keenable by hand)` : "") +
        (creemOn ? (w ? `, CREEM test wallet ${w.customerId} with ${credits} credits is emptied and cut loose` : ", no CREEM wallet") : ", CREEM not checked (no key)"),
    );
  }
  for (const d of toDelete) console.log(`  delete door: ${d.id} "${d.name}" (${isTestDoor(d) ? "test door" : "copy of the demo business"})`);
  const perDoor = new Map<string, number>();
  for (const b of bookingsGone) perDoor.set(b.doorId, (perDoor.get(b.doorId) ?? 0) + 1);
  for (const [doorId, n] of perDoor) console.log(`  delete ${n} bookings on ${doorId}`);
  for (const b of bookingsGone.filter(isTestRefusal)) console.log(`    refused E2E booking ${b.id} on ${b.doorId} (${b.request.guestName})`);
  if (logGone.length) console.log(`  delete ${logGone.length} log lines of ${toReset.map((d) => d.id).join(", ")}`);
  if (!toReset.length && !toDelete.length && !bookingsGone.length) console.log("  nothing to clean");

  if (!apply) return console.log("\nDry run: nothing was changed.");

  const backup = valuesOf("--backup")[0] ?? join(tmpdir(), `store-clean-${Date.now()}.json`);
  writeFileSync(
    backup,
    JSON.stringify({ at: new Date().toISOString(), toReset, toDelete, bookingsGone, logGone, wallets: [...wallets] }, null, 2),
  );
  console.log(`\nBackup of everything about to change: ${backup}`);

  for (const b of bookingsGone) {
    await r.del(K.booking(b.id), K.receipt(b.id));
    await r.srem(K.bookings, b.id);
    await r.srem(K.doorBookings(b.doorId), b.id);
  }
  for (const d of toReset) {
    const w = wallets.get(d.id);
    if (w) await removeWallet(d.id, w);
    await r.set(K.door(d.id), JSON.stringify(unclaimed(d)));
    await r.del(K.doorBookings(d.id));
  }
  for (const d of toDelete) {
    await r.del(K.door(d.id), K.doorBookings(d.id));
    await r.srem(K.doors, d.id);
  }
  for (const line of new Set(logGone)) await r.lrem(K.log, 0, line);

  console.log("\nAFTER", JSON.stringify(counts(await read(), watch), null, 2));
  if (creemOn) {
    for (const d of toReset) console.log(`CREEM wallet for ${d.id} after: ${JSON.stringify(await findWallet(d.id))}`);
  }
}

main().catch((e) => {
  console.error(`store-clean failed: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
