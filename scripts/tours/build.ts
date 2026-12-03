// Steps 2 and 3: a profile for every operator SELECT found (scripts/tours/discover.ts), read from the
// operator's own site by the door builder, then merged into the town without duplicates.
// Run:  pnpm dlx tsx --env-file-if-exists=.env.local scripts/tours/build.ts --max 60
//       pnpm dlx tsx scripts/tours/build.ts --apply      (no network: merge what is stored, print the numbers)
// Reads   data/towns/rovaniemi.merged.json (never written here) and rovaniemi.tours.select.json
// Keeps   data/towns/rovaniemi.tours.built.json  (every site read, so a rerun costs nothing)
// Writes  data/towns/rovaniemi.tours.json        (new doors + updates to doors the town has; /live reads it)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Door } from "@/contracts/door";
import type { Fact } from "@/contracts/fact";
import { geocodePlace, nearCentre } from "@/town/geocode";
import { TownDoorSchema, TownSchema, type TownDoor } from "@/town/town";

const args = process.argv.slice(2);
const applyOnly = args.includes("--apply");
const max = args.includes("--max") ? Number(args[args.indexOf("--max") + 1]) : 60;
// builder: the door builder (Keenable fetch with a schema). select: the same facts through Keenable SELECT.
const engine = args.includes("--engine") ? args[args.indexOf("--engine") + 1] : "select";
const BATCH = 12;
const slug = "rovaniemi";
const TOWN = "Rovaniemi";

const PER_SECOND = 4; // the whole team shares 10
const AT_ONCE = 5;
const MERGED = `data/towns/${slug}.merged.json`;
const SELECTED = `data/towns/${slug}.tours.select.json`;
const BUILT = `data/towns/${slug}.tours.built.json`;
const OUT = `data/towns/${slug}.tours.json`;

// ---------- what SELECT found ----------
export type Operator = { name: string; website?: string; host?: string; group: string; mentions: number; activity?: string; seenOn?: string };

const NOT_OWN_SITE = [
  "keenable.ai", "findland", "tripadvisor", "getyourguide", "viator", "visitrovaniemi", "visitfinland", "booking.com",
  "expedia", "klook", "trivago", "airbnb", "hotels.com", "agoda", "kayak", "lonelyplanet", "civitatis", "musement",
  "tiqets", "headout", "bokun", "fareharbor", "facebook.com", "instagram.com", "youtube.com", "tiktok.com",
  "linkedin.com", "x.com", "twitter.com", "wikipedia.org", "reddit.com", "google.", "yelp.", "fonecta", "finder.fi",
  "asiakastieto", "kauppalehti", "092.fi", "eniro", "oikotie", "tori.fi", "rovaniemi.tours", "adventuro", "lapland.fi",
  "santaclausvillage.info", "nordicvisitor", "discoveringfinland", "manawa", "withlocals", "tourradar", "peek.com",
  "rovaniemi.fi", "hellolapland", "lapland-welcome.blog", "nordicexperience", "rovaniemi-lapland", "medium.com",
  "wordpress.com", "blogspot", "pinterest", "apple.com", "trip.com", "skyscanner", "kkday", "tui.", "ctrip", "holidaycheck",
  "wikivoyage", "atlasobscura", "thrillophilia", "evendo", "bookinglapland", "laplandtours", "rovaniemitours", "ticketmaster",
  "wolt.com", "foodora", "eat.fi", "raflaamo", "lounaat.info", "untappd", "happycow", "restaurantguru", "thefork", "opentable",
  "vrbo", "lomarengas", "nettimokki", "gofinland", "hostelworld", "momondo", "cozycozy", "holidu",
];

function hostOf(u: string): string | undefined {
  try {
    return new URL(/^https?:\/\//.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return undefined;
  }
}
const ownSite = (h: string) => /\.[a-z]{2,}$/.test(h) && !NOT_OWN_SITE.some((bad) => h.includes(bad));

/** One row of SELECT's table answer: values split on commas, strings in JSON quotes. */
function splitRow(line: string): (string | null)[] {
  const out: (string | null)[] = [];
  let i = 0;
  while (i <= line.length) {
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length && line[j] !== '"') j += line[j] === "\\" ? 2 : 1;
      try {
        out.push(JSON.parse(line.slice(i, j + 1)));
      } catch {
        out.push(line.slice(i + 1, j));
      }
      i = j + 2;
    } else {
      let j = line.indexOf(",", i);
      if (j === -1) j = line.length;
      const v = line.slice(i, j).trim();
      out.push(v === "null" || v === "" ? null : v);
      i = j + 1;
    }
  }
  return out;
}

export function readOperators(): Operator[] {
  if (!existsSync(SELECTED)) return [];
  const saved = JSON.parse(readFileSync(SELECTED, "utf8")) as { groups: Record<string, { answer: string; pages?: string[] }> };
  const rows: Operator[] = [];
  for (const [group, g] of Object.entries(saved.groups)) {
    for (const text of g.pages?.length ? g.pages : [g.answer]) {
      const lines = text.split("\n");
      const head = lines.findIndex((l) => /^rows\[\d+\]\{/.test(l));
      if (head === -1) continue;
      const cols = /\{([^}]*)\}/.exec(lines[head])![1].split(",");
      for (const line of lines.slice(head + 1)) {
        if (!line.startsWith("  ")) break;
        const v = splitRow(line.trim());
        const get = (c: string) => v[cols.indexOf(c)] ?? undefined;
        const name = get("operator");
        if (!name) continue;
        const website = get("website");
        const host = website ? hostOf(website) : undefined;
        rows.push({
          name,
          website: host && ownSite(host) ? `https://${host}` : undefined,
          host: host && ownSite(host) ? host : undefined,
          group,
          mentions: Number(get("mentions") ?? 1),
          activity: get("activity"),
          seenOn: get("seen_on"),
        });
      }
    }
  }
  return rows;
}

const KIND_OF_GROUP: Record<string, string> = {
  husky: "husky safari", reindeer: "reindeer farm", snowmobile: "snowmobile tour", aurora: "northern lights tour",
  "winter-activities": "tour guide", "summer-activities": "tour guide", rental: "ski rental", sauna: "sauna",
  "santa-family": "attraction", transfers: "taxi", stays: "guesthouse", restaurants: "restaurant", operators: "tour guide",
  cafes: "cafe", shops: "shop", wellness: "beauty shop", trades: "local service",
};
const KIND_WORDS: [RegExp, string][] = [
  [/ice fishing|pilkki/i, "ice fishing"], [/snowshoe|lumikenk/i, "snowshoe tour"], [/float/i, "ice floating"],
  [/horse|riding|ratsast/i, "horse riding"], [/photo|valokuv/i, "photography tour"], [/igloo/i, "igloo"],
  [/cabin|cottage|mökki|villa|chalet/i, "cabin"], [/caf[eé]|coffee|kahvila/i, "cafe"], [/bike|pyörä/i, "bike rental"],
  [/bus|charter|tilausajo/i, "bus charter"], [/hairdress|barber|kampaamo|parturi/i, "hairdresser"],
  [/souvenir|gift|handicraft/i, "souvenir shop"], [/massage|spa\b/i, "massage shop"],
];
export function kindOf(o: Operator): string {
  if (o.group.startsWith("register:")) return o.group.slice(9);
  const base = KIND_OF_GROUP[o.group] ?? "tour guide";
  if (["husky safari", "reindeer farm", "snowmobile tour", "northern lights tour", "sauna", "taxi", "restaurant"].includes(base)) {
    if (base === "northern lights tour" && /photo/i.test(o.activity ?? "") && !/aurora|northern|lights/i.test(o.activity ?? "")) return "photography tour";
    if (base === "restaurant" && /^(caf[eé]|coffee)/i.test(o.activity ?? "")) return "cafe";
    if (base === "taxi" && /bus|charter|coach/i.test(o.activity ?? "") && !/taxi/i.test(o.activity ?? "")) return "bus charter";
    return base;
  }
  for (const [re, kind] of KIND_WORDS) if (re.test(o.activity ?? "")) return kind;
  return base;
}

// Companies from the register that gave it a website (scripts/tours/register.ts). Lines of business a guest
// or resident books: travel, food, stays, shops, transport, repairs, personal services, trades.
const REGISTER = `data/towns/${slug}.register.json`;
const BOOKED_LINES = ["79", "55", "56", "93", "47", "49", "77", "90", "91", "96", "95", "43", "86", "74", "81", "85", "88", "45"];
const LINE_KINDS: [RegExp, string][] = [
  [/travel agen|tour operator|reservation service|guide/i, "tour guide"], [/restaurant|food service|catering/i, "restaurant"],
  [/caf[eé]|beverage/i, "cafe"], [/hotel|accommodation|holiday|camping/i, "guesthouse"], [/taxi|passenger/i, "taxi"],
  [/hairdress|barber/i, "hairdresser"], [/beauty|wellbeing|sauna/i, "beauty shop"], [/photograph/i, "photographer"],
  [/plumb|heat and air/i, "plumber"], [/electrical install/i, "electrician"], [/motor vehicle/i, "car repair"],
  [/retail/i, "shop"], [/rent|leas/i, "rental"], [/sport|fitness|recreation|amusement/i, "sports centre"],
  [/dental|medical|physio|health/i, "health"], [/clean/i, "cleaning"], [/construction|build|paint|floor|roof|install/i, "builder"],
  [/education|school|instruction/i, "school"],
];
export function registerOperators(): Operator[] {
  if (!existsSync(REGISTER)) return [];
  const reg = JSON.parse(readFileSync(REGISTER, "utf8")) as { companies: { name: string; line?: string; lineText?: string; website: string }[] };
  const out: Operator[] = [];
  for (const c of reg.companies) {
    const rank = BOOKED_LINES.indexOf((c.line ?? "").slice(0, 2));
    const host = hostOf(c.website);
    if (rank === -1 || !host || !ownSite(host)) continue;
    const kind = LINE_KINDS.find(([re]) => re.test(c.lineText ?? ""))?.[1] ?? "local service";
    // Below every operator SELECT found, travel lines first.
    out.push({ name: c.name, website: `https://${host}`, host, group: `register:${kind}`, mentions: 1 - (rank + 1) / 100, activity: c.lineText });
  }
  return out;
}

/** One candidate per own website: the name most pages use, the group that mentions it most. */
export function candidates(rows: Operator[]): Operator[] {
  const byHost = new Map<string, Operator>();
  for (const r of rows) {
    if (!r.host) continue;
    const have = byHost.get(r.host);
    if (!have || r.mentions > have.mentions) byHost.set(r.host, { ...r, mentions: r.mentions + (have?.mentions ?? 0) });
    else have.mentions += r.mentions;
  }
  return [...byHost.values()].sort((a, b) => b.mentions - a.mentions);
}

// ---------- the store of what was read ----------
type Profile = Pick<Door, "id" | "name" | "town" | "website" | "offers" | "hours" | "phone" | "email" | "bookingMethod"> & { facts: Fact[] };
type Entry = { name: string; kind: string; group: string; mentions: number; at: string; profile?: Profile; failed?: string; spot?: { lat: number; lng: number } | null; engine?: "select" };
type Built = { credits: { selectQueries: number; profileQueries?: number; searches: number; pages: number }; sites: Record<string, Entry> };
const built: Built = existsSync(BUILT) ? JSON.parse(readFileSync(BUILT, "utf8")) : { credits: { selectQueries: 0, searches: 0, pages: 0 }, sites: {} };

// ---------- Keenable gate ----------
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
  if (res.ok && url.includes("/v1/search")) built.credits.searches += 1;
  if (res.ok && url.includes("/v1/fetch") && typeof init?.body === "string") {
    try {
      built.credits.pages += (JSON.parse(init.body).urls ?? []).length;
    } catch {}
  }
  return res;
}) as typeof fetch;

// ---------- merge ----------
const AREA = /rovaniemi|sinett|ranua|vikaj|napapiiri|arctic circle|saarenkyl|apukka|ounasvaara|norvaj|muurola|meltaus|vanttaus|oikarainen|nivankyl|hirvas|misi\b|tapionkyl|pöyliö|\b9[67]\d{3}\b/i;
function inArea(p: Profile): boolean {
  const where = p.facts.filter((f) => f.about === "town" || f.about === "area").map((f) => f.value);
  if (p.town) where.push(p.town);
  return where.length === 0 || where.some((w) => AREA.test(w));
}
const NOT_FOUND = new Set(["", "null", "unknown", "none", "n/a", "not found"]);
const found = (v: string | undefined) => (v && !NOT_FOUND.has(v.trim().toLowerCase()) ? v.trim() : undefined);
const OSM = /openstreetmap\.org/;
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(oy|ky|tmi|ltd|ab|ry|restaurant|ravintola|cafe|kahvila|rovaniemi|lapland|finland)\b/g, "").replace(/[^a-z0-9]+/g, "");
function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dy = (a.lat - b.lat) * 111_320;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

const BOOKING = `data/towns/${slug}.tours.booking.json`;
type BookingSaved = { credits: { searches: number; pages: number }; doors: Record<string, { at: string; bookingMethod: Door["bookingMethod"]; evidence?: string; sourceUrl?: string }> };
const bookingSaved = (): BookingSaved => (existsSync(BOOKING) ? JSON.parse(readFileSync(BOOKING, "utf8")) : { credits: { searches: 0, pages: 0 }, doors: {} });
const bookingAnswers = () => bookingSaved().doors;

type Result = { doors: TownDoor[]; updates: Record<string, Partial<TownDoor>>; dropped: Record<string, number> };

function merge(town: { doors: TownDoor[]; centre: { lat: number; lng: number } }, claimedIds: Set<string>, claimedHosts: Set<string>): Result {
  const byHost = new Map<string, TownDoor>();
  for (const d of town.doors) {
    const h = d.website ? hostOf(d.website) : undefined;
    if (h && !byHost.has(h)) byHost.set(h, d);
  }
  const doors: TownDoor[] = [];
  const updates: Record<string, Partial<TownDoor>> = {};
  const dropped: Record<string, number> = {};
  const drop = (why: string) => void (dropped[why] = (dropped[why] ?? 0) + 1);
  const seenNames = new Map<string, TownDoor>();

  const update = (old: TownDoor, p: Profile): void => {
    if (old.status !== "unclaimed" || claimedIds.has(old.id)) return drop("claimed, left alone");
    if (old.offers.length >= p.offers.length && old.offers.length > 0) return drop("the town already has its profile");
    const osmFacts = old.facts.filter((f) => OSM.test(f.sourceUrl));
    const osm = (about: string) => osmFacts.find((f) => f.about === about)?.value;
    const skip = new Set(["name", "town", ...(osm("phone") ? ["phone"] : []), ...(osm("email") ? ["email"] : [])]);
    const hours = found(p.hours);
    const logo = p.facts.find((f) => f.about === "logo")?.value;
    updates[old.id] = {
      website: old.website ?? p.website,
      offers: p.offers,
      hours: hours ?? old.hours,
      phone: osm("phone") ?? found(p.phone) ?? old.phone,
      email: osm("email") ?? found(p.email) ?? old.email,
      bookingMethod: p.bookingMethod === "unknown" ? old.bookingMethod : p.bookingMethod,
      ...(logo ? { logo } : {}),
      facts: [...osmFacts.filter((f) => !(f.about === "hours" && hours)), ...p.facts.filter((f) => !skip.has(f.about) && found(f.value))],
      ...(osmFacts.length ? { source: "keenable+osm" as const } : {}),
    };
  };

  for (const [host, e] of Object.entries(built.sites).sort((a, b) => b[1].mentions - a[1].mentions)) {
    // A "price" without a currency is a discount or a count, not a price (spot check: "-15%").
    const p = e.profile && {
      ...e.profile,
      offers: e.profile.offers.map((o) => (o.price && !/€|eur|\$|£|\bkr\b|sek|usd/i.test(o.price) ? { name: o.name } : o)),
    };
    if (!p) {
      drop("site could not be read");
      continue;
    }
    if (claimedHosts.has(host)) {
      drop("claimed, left alone");
      continue;
    }
    if (!inArea(p)) {
      drop("not in or near Rovaniemi");
      continue;
    }
    if (p.offers.length === 0 && !p.phone && !p.email) {
      drop("nothing useful on the site (reseller, directory or empty)");
      continue;
    }
    const sameHost = byHost.get(host);
    if (sameHost) {
      update(sameHost, p);
      continue;
    }
    const key = norm(p.name) || host;
    const spot = e.spot ?? null;
    // Same business under another address: same name, and within 150 metres when both have a real position.
    const twin = town.doors.find((d) => {
      const dk = norm(d.name);
      if (dk.length < 4 || key.length < 4 || dk !== key) return false;
      return !spot || d.placed === "near-centre" || metres(spot, d) <= 150 || !d.website;
    });
    if (twin) {
      update(twin, p);
      continue;
    }
    if (seenNames.has(key)) {
      drop("same business on a second website");
      continue;
    }
    const at = spot ?? nearCentre(p.id, town.centre);
    const logo = p.facts.find((f) => f.about === "logo")?.value;
    const door = TownDoorSchema.safeParse({
      ...p,
      town: TOWN,
      status: "unclaimed",
      kind: e.kind,
      lat: Number(at.lat.toFixed(6)),
      lng: Number(at.lng.toFixed(6)),
      placed: spot ? "geocoded" : "near-centre",
      ...(logo ? { logo } : {}),
      source: "keenable",
    });
    if (!door.success) {
      drop("profile did not pass the door shape");
      continue;
    }
    seenNames.set(key, door.data);
    doors.push(door.data);
  }

  // The second pass (scripts/tours/booking-pass.ts): an answer with its sentence fills in "unknown", never anything else.
  for (const [id, a] of Object.entries(bookingAnswers())) {
    if (a.bookingMethod === "unknown" || !a.evidence || !a.sourceUrl) continue;
    // The sentence has to be about that way of booking, not a heading like "Contact us".
    const proof: Record<string, RegExp> = {
      online: /book|varaa|varau|reserv|shop|kauppa|osta|buy|order|tilaa|cart|ticket|liput/i,
      email: /@|e-?mail|sähköposti/i,
      phone: /\d[\d ()-]{5,}|call|soita|puh|tel/i,
      form: /form|lomake|tarjous|quote|enquir|inquir|request|yhteydenotto|booking/i,
    };
    if (!proof[a.bookingMethod]?.test(a.evidence)) continue;
    const fact: Fact = { about: "bookingMethod", value: `${a.bookingMethod}: ${a.evidence}`, sourceUrl: a.sourceUrl, readAt: a.at };
    const mine = doors.find((d) => d.id === id);
    if (mine) {
      if (mine.bookingMethod === "unknown") {
        mine.bookingMethod = a.bookingMethod;
        mine.facts = [...mine.facts.filter((f) => f.about !== "bookingMethod"), fact];
      }
      continue;
    }
    const old = town.doors.find((d) => d.id === id);
    if (!old || old.status !== "unclaimed" || claimedIds.has(id)) continue;
    const cur = updates[id];
    if ((cur?.bookingMethod ?? old.bookingMethod) !== "unknown") continue;
    updates[id] = { ...cur, bookingMethod: a.bookingMethod, facts: [...(cur?.facts ?? old.facts).filter((f) => f.about !== "bookingMethod"), fact] };
  }
  return { doors, updates, dropped };
}

const TRAVEL_KINDS = new Set([
  "husky safari", "reindeer farm", "snowmobile tour", "northern lights tour", "tour guide", "tour office", "ice fishing",
  "snowshoe tour", "ice floating", "horse riding", "photography tour", "ski rental", "rental", "bike rental", "sauna",
  "attraction", "theme park", "taxi", "bus charter", "guesthouse", "cabin", "igloo", "resort", "hotel", "hostel", "campsite",
  "chalet", "apartment",
]);

function report(town: { doors: TownDoor[] }, r: Result, before: TownDoor[]) {
  const after = [...town.doors.map((d) => (r.updates[d.id] ? ({ ...d, ...r.updates[d.id] } as TownDoor) : d)), ...r.doors];
  const kinds = [...new Set(after.map((d) => d.kind))].sort();
  const count = (list: TownDoor[], kind: string) => {
    const k = list.filter((d) => d.kind === kind);
    return `${String(k.length).padStart(4)} ${String(k.filter((d) => d.offers.length).length).padStart(4)} ${String(k.filter((d) => d.offers.some((o) => o.price)).length).padStart(4)}`;
  };
  console.log(`\nkind                      before: all offers priced   after: all offers priced`);
  for (const k of kinds) {
    if (count(before, k) === count(after, k)) continue;
    console.log(`${k.padEnd(26)}        ${count(before, k)}          ${count(after, k)}`);
  }
  const travel = (l: TownDoor[]) => l.filter((d) => TRAVEL_KINDS.has(d.kind));
  const line = (label: string, l: TownDoor[]) => {
    const n = (f: (d: TownDoor) => boolean) => l.filter(f).length;
    console.log(
      `${label}: ${l.length} businesses, ${n((d) => d.offers.length > 0)} with offers, ${n((d) => d.offers.some((o) => o.price))} with a price, ` +
        `${n((d) => !!d.phone)} phone, ${n((d) => !!d.email)} email | books by phone ${n((d) => d.bookingMethod === "phone")}, email ${n((d) => d.bookingMethod === "email")}, ` +
        `form ${n((d) => d.bookingMethod === "form")}, online ${n((d) => d.bookingMethod === "online")}, not stated ${n((d) => d.bookingMethod === "unknown")}`,
    );
  };
  line("\nwhole town before     ", before);
  line("whole town after      ", after);
  line("travel operators before", travel(before));
  line("travel operators after ", travel(after));
  const sites = Object.values(built.sites);
  console.log(`\nsites read: ${sites.length} (${sites.filter((s) => s.profile).length} with a profile). New doors: ${r.doors.length}. Doors of the town updated: ${Object.keys(r.updates).length}.`);
  console.log(`left out: ${JSON.stringify(r.dropped)}`);
  const c = built.credits;
  const b = bookingSaved().credits;
  const credits = c.searches + c.pages + b.searches + b.pages;
  console.log(
    `Keenable used by this task: ${c.selectQueries} SELECT queries; profiles ${c.searches} searches + ${c.pages} pages; ` +
      `booking pass ${b.searches} searches + ${b.pages} pages = ${credits} credits ($${(credits * 0.004).toFixed(2)})`,
  );
}

async function claimed(): Promise<{ ids: Set<string>; hosts: Set<string> }> {
  const ids = new Set<string>();
  const hosts = new Set<string>();
  try {
    const { sharedStore } = await import("@/store/shared");
    for (const d of await sharedStore.listDoors()) {
      if (d.status === "unclaimed") continue;
      ids.add(d.id);
      const h = d.website ? hostOf(d.website) : undefined;
      if (h) hosts.add(h);
    }
    console.log(`store: ${ids.size} claimed doors are left alone`);
  } catch (e) {
    console.log(`store not readable (${(e as Error).message})`);
  }
  return { ids, hosts };
}

function save(town: { doors: TownDoor[]; centre: { lat: number; lng: number } }, c: { ids: Set<string>; hosts: Set<string> }): Result {
  writeFileSync(BUILT, JSON.stringify(built, null, 1) + "\n");
  const r = merge(town, c.ids, c.hosts);
  // Keep what other steps of this task wrote into the file (the booking pass), under their own keys.
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
  writeFileSync(OUT, JSON.stringify({ ...old, town: TOWN, builtAt: new Date().toISOString(), doors: r.doors, updates: r.updates }, null, 1) + "\n");
  return r;
}

async function main() {
  const town = TownSchema.parse(JSON.parse(readFileSync(MERGED, "utf8")));
  const c = await claimed();
  const discovery = existsSync(SELECTED) ? (JSON.parse(readFileSync(SELECTED, "utf8")).queries ?? 0) : 0;
  built.credits.selectQueries = discovery + (built.credits.profileQueries ?? 0);
  if (applyOnly) return report(town, save(town, c), town.doors);
  // A timeout or a page answer that could not be made says nothing about the business: read those again, once.
  const secondTry = new Set<string>();
  for (const [h, e] of Object.entries(built.sites)) {
    if (e.failed && !e.failed.startsWith("again: ")) {
      secondTry.add(h);
      delete built.sites[h];
    }
  }

  const haveProfile = new Set(town.doors.filter((d) => d.website && d.offers.length > 0).map((d) => hostOf(d.website!)));
  const all = candidates([...readOperators(), ...registerOperators()]);
  const todo = all.filter((o) => !built.sites[o.host!] && !haveProfile.has(o.host!) && !c.hosts.has(o.host!)).slice(0, max);
  console.log(`SELECT found ${all.length} own websites. ${all.filter((o) => haveProfile.has(o.host!)).length} already have a profile in the town. Reading ${todo.length} now.`);

  if (engine === "select") {
    const { readProfiles } = await import("./select-profile");
    const batches: Operator[][] = [];
    for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
    let nextBatch = 0;
    const t0 = performance.now();
    async function batchWorker() {
      while (nextBatch < batches.length && !stop) {
        const n = nextBatch++;
        const batch = batches[n];
        const { byHost, queries } = await readProfiles(batch.map((o) => ({ host: o.host!, website: o.website! })), `batch ${n + 1}/${batches.length}`);
        built.credits.selectQueries += queries;
        built.credits.profileQueries = (built.credits.profileQueries ?? 0) + queries;
        for (const o of batch) {
          const at = new Date().toISOString();
          const base = { name: o.name, kind: kindOf(o), group: o.group, mentions: o.mentions, at };
          const r = byHost.get(o.host!);
          if (!r?.door) {
            built.sites[o.host!] = { ...base, failed: (secondTry.has(o.host!) ? "again: " : "") + (r?.failed ?? "not read") };
            console.log(`FAIL ${o.name} ${o.host}: ${r?.failed}`);
            continue;
          }
          const d = r.door;
          const profile: Profile = { id: d.id, name: d.name, town: d.town, website: d.website, offers: d.offers, hours: d.hours, phone: d.phone, email: d.email, bookingMethod: d.bookingMethod, facts: d.facts };
          const spot = inArea(profile) && (d.offers.length || d.phone || d.email) ? await geocodePlace([`${d.name}, ${TOWN}`], town.centre) : null;
          built.sites[o.host!] = { ...base, profile, spot, engine: "select" };
          console.log(`OK   ${d.name} (${base.kind}): ${d.offers.length} offers, ${d.offers.filter((x) => x.price).length} priced, books by ${d.bookingMethod}`);
        }
        writeFileSync(BUILT, JSON.stringify(built, null, 1) + "\n");
        console.log(`---- batch ${n + 1}/${batches.length} done at ${((performance.now() - t0) / 1000).toFixed(0)}s`);
      }
    }
    await Promise.all(Array.from({ length: 3 }, batchWorker));
    if (stop) console.error(`STOPPED: ${stop}`);
    return report(town, save(town, c), town.doors);
  }

  const { KeenableDoorBuilder } = await import("@/doors/keenable-door-builder");
  const builder = new KeenableDoorBuilder();
  const t0 = performance.now();
  let next = 0;
  let sinceSave = 0;
  async function worker() {
    while (next < todo.length && !stop) {
      const o = todo[next++];
      const at = new Date().toISOString();
      const s = ((performance.now() - t0) / 1000).toFixed(0).padStart(4);
      const base = { name: o.name, kind: kindOf(o), group: o.group, mentions: o.mentions, at };
      try {
        let door: Door | undefined;
        for (let attempt = 0; !door; attempt++) {
          try {
            door = await builder.buildFromSite(o.website!);
          } catch (e) {
            const msg = (e as Error).message;
            if (stop || attempt >= 2 || !/429|rate limit|too many/i.test(msg)) throw e;
            await new Promise((r) => setTimeout(r, 4000));
          }
        }
        const profile: Profile = { id: door.id, name: door.name, town: door.town, website: door.website, offers: door.offers, hours: door.hours, phone: door.phone, email: door.email, bookingMethod: door.bookingMethod, facts: door.facts };
        const spot = inArea(profile) ? await geocodePlace([`${door.name}, ${TOWN}`], town.centre) : null;
        built.sites[o.host!] = { ...base, profile, spot };
        console.log(`${s}s OK   ${door.name} (${base.kind}): ${door.offers.length} offers, ${door.offers.filter((x) => x.price).length} priced, books by ${door.bookingMethod}`);
      } catch (e) {
        if (stop) break;
        built.sites[o.host!] = { ...base, failed: (e as Error).message.slice(0, 200) };
        console.log(`${s}s FAIL ${o.name} ${o.host}: ${(e as Error).message.slice(0, 100)}`);
      }
      if (++sinceSave >= 20) {
        sinceSave = 0;
        writeFileSync(BUILT, JSON.stringify(built, null, 1) + "\n");
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (stop) console.error(`STOPPED: ${stop}`);
  report(town, save(town, c), town.doors);
}

if (process.argv[1]?.endsWith("build.ts")) main().then(() => process.exit(stop ? 1 : 0));
