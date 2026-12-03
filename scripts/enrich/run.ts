// Give the OpenStreetMap doors of a town a real profile, read from their own website by the Keenable door builder.
// Reads data/towns/<town>.merged.json, keeps what it read in data/towns/<town>.enriched.json (so a rerun of
// `pnpm town:osm` loses nothing) and writes the profiles back into the merged file.
// Run:  pnpm dlx tsx --env-file-if-exists=.env.local scripts/enrich/run.ts rovaniemi --max 50
//       pnpm dlx tsx scripts/enrich/run.ts rovaniemi --apply     (no network: put stored profiles back, print the numbers)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { TownSchema, type TownDoor } from "@/town/town";

const args = process.argv.slice(2);
const slug = (args.find((a) => !a.startsWith("--") && !/^\d+$/.test(a)) ?? "").toLowerCase();
if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
  console.error("Usage: scripts/enrich/run.ts <town> [--max 50] [--apply]");
  process.exit(1);
}
const applyOnly = args.includes("--apply");
const max = args.includes("--max") ? Number(args[args.indexOf("--max") + 1]) : 50;

const PER_SECOND = 4; // the whole team shares 10
const AT_ONCE = 5;
const MERGED = `data/towns/${slug}.merged.json`;
const STORE = `data/towns/${slug}.enriched.json`;

type Profile = Pick<Door, "offers" | "hours" | "phone" | "email" | "bookingMethod"> & { logo?: string; facts: Fact[] };
type Entry = { website: string; at: string; profile?: Profile; failed?: string };
type Enriched = { town: string; credits: { searches: number; pages: number }; doors: Record<string, Entry> };

const enriched: Enriched = existsSync(STORE)
  ? JSON.parse(readFileSync(STORE, "utf8"))
  : { town: slug, credits: { searches: 0, pages: 0 }, doors: {} };

// ---- Keenable gate: every request of this process, at most PER_SECOND, counted as credits ----
const stamps: number[] = [];
async function acquire() {
  for (;;) {
    const now = Date.now();
    while (stamps.length && now - stamps[0] >= 1000) stamps.shift();
    if (stamps.length < PER_SECOND) return void stamps.push(now);
    await new Promise((r) => setTimeout(r, 1000 - (now - stamps[0]) + 5));
  }
}
let stop: string | undefined;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!/^https:\/\/[a-z.]*keenable\.ai\//.test(url)) return realFetch(input, init);
  await acquire();
  const res = await realFetch(input, init);
  if (res.status === 402) stop = "Keenable answered 402: out of credits";
  if (res.ok && url.includes("/v1/search")) enriched.credits.searches += 1;
  if (res.ok && url.includes("/v1/fetch") && typeof init?.body === "string") {
    try {
      enriched.credits.pages += (JSON.parse(init.body).urls ?? []).length;
    } catch {}
  }
  return res;
}) as typeof fetch;

async function balance(): Promise<number | undefined> {
  if (!process.env.KEENABLE_API_KEY) return undefined;
  try {
    const res = await realFetch("https://api.keenable.ai/v1/billing", {
      headers: { "X-API-Key": process.env.KEENABLE_API_KEY },
      signal: AbortSignal.timeout(10_000),
    });
    const j = await res.json();
    const b = j?.account?.balance?.available ?? j?.usage?.credits_remaining;
    return typeof b === "object" && b ? Number(b.amount ?? b.amount_decimal) : b;
  } catch {
    return undefined;
  }
}

// ---- order: travel first ----
const TRAVEL_KINDS = [
  "tour guide", "tour office", "attraction", "theme park", "horse riding", "sauna", "resort", "hotel", "guesthouse",
  "hostel", "campsite", "chalet", "apartment", "restaurant", "rental", "cafe", "bar", "pub", "sports centre",
];
const TRAVEL_WORDS = /husky|reindeer|poro|safari|snowmobile|aurora|northern light|revontul|sauna|tour|adventure|arctic|lapland|santa|igloo|rental|vuokra/i;
function rank(d: TownDoor): number {
  const k = TRAVEL_KINDS.indexOf(d.kind);
  if (TRAVEL_WORDS.test(d.name) && (k === -1 || k > 4)) return 4.5;
  return k === -1 ? 100 : k;
}

const OSM = /openstreetmap\.org/;
function host(u: string) {
  return new URL(u).hostname.toLowerCase().replace(/^www\./, "");
}
function cleanUrl(u: string) {
  const x = new URL(u);
  x.hash = "";
  x.hostname = x.hostname.toLowerCase();
  return x.toString().replace(/\/+$/, "");
}
const NOT_FOUND = new Set(["", "null", "unknown", "none", "n/a", "not found"]);
function found(v: string | undefined): string | undefined {
  return v && !NOT_FOUND.has(v.trim().toLowerCase()) ? v.trim() : undefined;
}

// ---- put stored profiles into the merged town ----
function apply(door: TownDoor): TownDoor {
  const entry = enriched.doors[door.id];
  if (!entry?.profile || door.status !== "unclaimed") return door;
  const p = entry.profile;
  const osmFacts = door.facts.filter((f) => OSM.test(f.sourceUrl));
  const osm = (about: string) => osmFacts.find((f) => f.about === about)?.value;
  const hours = found(p.hours);
  const phone = osm("phone") ?? found(p.phone);
  const email = osm("email") ?? found(p.email);
  const drop = new Set(["name", "town", ...(osm("phone") ? ["phone"] : []), ...(osm("email") ? ["email"] : [])]);
  const facts = [
    ...osmFacts.filter((f) => !(f.about === "hours" && hours)),
    ...p.facts.filter((f) => !drop.has(f.about) && found(f.value)),
  ];
  return {
    ...door,
    offers: p.offers,
    hours: hours ?? osm("hours"),
    phone,
    email,
    bookingMethod: p.bookingMethod,
    logo: p.logo ?? door.logo,
    facts,
    source: "keenable+osm",
  };
}

function report(doors: TownDoor[]) {
  const n = (f: (d: TownDoor) => boolean) => doors.filter(f).length;
  const tried = Object.values(enriched.doors);
  const mine = doors.filter((d) => enriched.doors[d.id]?.profile);
  const m = (f: (d: TownDoor) => boolean) => mine.filter(f).length;
  const by = (k: string) => (d: TownDoor) => d.bookingMethod === k;
  const priced = (d: TownDoor) => d.offers.some((o) => o.price);
  const credits = enriched.credits.searches + enriched.credits.pages;
  console.log(`\n${slug}: ${doors.length} businesses on the map`);
  console.log(`websites read in this task: ${tried.length} (${mine.length} got a profile, ${tried.length - mine.length} could not be read)`);
  console.log(`                      whole town   of which from this task`);
  console.log(`with offers           ${String(n((d) => d.offers.length > 0)).padStart(10)}   ${m((d) => d.offers.length > 0)}`);
  console.log(`with a price          ${String(n(priced)).padStart(10)}   ${m(priced)}`);
  console.log(`with a phone          ${String(n((d) => !!d.phone)).padStart(10)}   ${m((d) => !!d.phone)}`);
  console.log(`with an email         ${String(n((d) => !!d.email)).padStart(10)}   ${m((d) => !!d.email)}`);
  console.log(`book by phone         ${String(n(by("phone"))).padStart(10)}   ${m(by("phone"))}`);
  console.log(`book by email         ${String(n(by("email"))).padStart(10)}   ${m(by("email"))}`);
  console.log(`book by form          ${String(n(by("form"))).padStart(10)}   ${m(by("form"))}`);
  const buyers = (d: TownDoor) => ["phone", "email", "form"].includes(d.bookingMethod);
  console.log(`OUR BUYERS (the three) ${String(n(buyers)).padStart(9)}   ${m(buyers)}`);
  console.log(`online booking system ${String(n(by("online"))).padStart(10)}   ${m(by("online"))}`);
  console.log(`not stated            ${String(n(by("unknown"))).padStart(10)}   ${m(by("unknown"))}`);
  console.log(`Keenable credits used by this task: ${credits} (${enriched.credits.searches} searches + ${enriched.credits.pages} pages), $${(credits * 0.004).toFixed(2)}`);
}

function save(town: { doors: TownDoor[] } & Record<string, unknown>) {
  writeFileSync(STORE, JSON.stringify(enriched, null, 1) + "\n");
  const out = TownSchema.parse({ ...town, doors: town.doors.map(apply) });
  writeFileSync(MERGED, JSON.stringify(out, null, 1) + "\n");
  return out.doors;
}

async function main() {
  const town = TownSchema.parse(JSON.parse(readFileSync(MERGED, "utf8")));
  if (applyOnly) return report(save(town));
  // A timeout or a rate limit says nothing about the business: read those again, once.
  for (const [id, e] of Object.entries(enriched.doors)) {
    if (e.failed && /did not respond|429|rate limit|timeout/i.test(e.failed) && !/^again: /.test(e.failed)) delete enriched.doors[id];
  }
  const secondTry = new Set(Object.keys(JSON.parse(existsSync(STORE) ? readFileSync(STORE, "utf8") : "{\"doors\":{}}").doors));

  // Doors an owner has claimed live in the store. Their business is never touched, whatever id it has here.
  const claimedIds = new Set<string>();
  const claimedHosts = new Set<string>();
  try {
    const { sharedStore } = await import("@/store/shared");
    for (const d of await sharedStore.listDoors()) {
      if (d.status === "unclaimed") continue;
      claimedIds.add(d.id);
      if (d.website) claimedHosts.add(host(d.website));
    }
    console.log(`store: ${claimedIds.size} claimed doors are left alone`);
  } catch (e) {
    console.log(`store not readable (${(e as Error).message}); the town file has no claimed door`);
  }

  const todo = town.doors
    .filter((d) => d.website && d.status === "unclaimed" && !enriched.doors[d.id])
    .filter((d) => d.source === "osm" && d.offers.length === 0)
    .filter((d) => {
      try {
        return !claimedIds.has(d.id) && !claimedHosts.has(host(d.website!));
      } catch {
        return false;
      }
    })
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, max);
  const left = town.doors.filter((d) => d.source === "osm" && d.website && !enriched.doors[d.id]).length - todo.length;
  console.log(`${todo.length} websites to read now, ${left} after this run`);

  const hostNames = new Map<string, Set<string>>();
  for (const d of town.doors) {
    if (!d.website) continue;
    try {
      const h = host(d.website);
      hostNames.set(h, (hostNames.get(h) ?? new Set()).add(cleanUrl(d.website)));
    } catch {}
  }

  const { KeenableDoorBuilder } = await import("@/doors/keenable-door-builder");
  const builder = new KeenableDoorBuilder();
  const before = await balance();
  const t0 = performance.now();
  const sameUrl = new Map<string, Promise<Door>>();

  async function build(url: string): Promise<Door> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await builder.buildFromSite(url);
      } catch (e) {
        const msg = (e as Error).message;
        if (stop || attempt >= 2 || !/429|rate limit|too many/i.test(msg)) throw e;
        const wait = Number(/(\d+)\s*s/.exec(msg)?.[1] ?? 3);
        await new Promise((r) => setTimeout(r, Math.min(wait, 20) * 1000));
      }
    }
  }

  let next = 0;
  async function worker() {
    while (next < todo.length && !stop) {
      const d = todo[next++];
      const at = new Date().toISOString();
      const s = () => ((performance.now() - t0) / 1000).toFixed(0).padStart(4);
      try {
        const url = cleanUrl(d.website!);
        let job = sameUrl.get(url);
        if (!job) sameUrl.set(url, (job = build(url)));
        const door = await job;
        // A page of a site shared by several businesses (a shopping village, a hotel group): only what
        // this business's own page says counts as its offers.
        const shared = (hostNames.get(host(url))?.size ?? 1) > 1 && new URL(url).pathname.length > 1;
        const mine = (f: Fact) => !shared || f.about !== "offer" || cleanUrl(f.sourceUrl) === url;
        const facts = door.facts.filter(mine);
        const kept = new Set(facts.filter((f) => f.about === "offer").map((f) => f.value));
        const offers = door.offers.filter((o) => kept.has(o.price ? `${o.name}, ${o.price}` : o.name));
        enriched.doors[d.id] = {
          website: url,
          at,
          profile: {
            offers,
            hours: door.hours,
            phone: door.phone,
            email: door.email,
            bookingMethod: door.bookingMethod,
            logo: facts.find((f) => f.about === "logo")?.value,
            facts,
          },
        };
        console.log(`${s()}s OK   ${d.name} (${d.kind}): ${offers.length} offers, ${offers.filter((o) => o.price).length} priced, books by ${door.bookingMethod}`);
      } catch (e) {
        if (stop) break;
        const again = secondTry.has(d.id) ? "again: " : "";
        enriched.doors[d.id] = { website: d.website!, at, failed: again + (e as Error).message.slice(0, 200) };
        console.log(`${s()}s FAIL ${d.name}: ${(e as Error).message.slice(0, 120)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (stop) console.error(`STOPPED: ${stop}`);

  const doors = save(town);
  const after = await balance();
  report(doors);
  if (before !== undefined && after !== undefined) {
    console.log(`Keenable balance (whole team, dollars):${before} before this run, ${after} after`);
  }
}

main().then(() => process.exit(stop ? 1 : 0));
